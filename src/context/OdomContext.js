import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

import ROSLIB from "roslib";
import * as THREE from "three";
import { RosContext } from "./RosContext";
import { TopicsContext } from "./TopicsContext";

export const OdomContext = createContext({ odomData: null, transformPose: () => null });

const normalizeFrameId = (frameId) => (frameId || "").replace(/^\//, "");

const identityTransform = () => ({
  position: new THREE.Vector3(),
  orientation: new THREE.Quaternion(),
});

const inverseTransform = ({ position, orientation }) => {
  const inverseOrientation = orientation.clone().invert();
  return {
    position: position.clone().negate().applyQuaternion(inverseOrientation),
    orientation: inverseOrientation,
  };
};

const composeTransforms = (outer, inner) => ({
  position: inner.position.clone().applyQuaternion(outer.orientation).add(outer.position),
  orientation: outer.orientation.clone().multiply(inner.orientation),
});

const stampToNanoseconds = (stamp) => {
  if (!stamp || !Number.isFinite(stamp.sec) || !Number.isFinite(stamp.nanosec)) return null;
  return stamp.sec * 1e9 + stamp.nanosec;
};

const transformAtStamp = (samples, targetStamp) => {
  if (!samples?.length) return null;
  const staticSample = samples.find((sample) => sample.isStatic);
  if (staticSample) return staticSample;
  if (targetStamp == null) return samples[samples.length - 1];

  let before = null;
  let after = null;
  for (const sample of samples) {
    if (sample.stamp <= targetStamp && (!before || sample.stamp > before.stamp)) before = sample;
    if (sample.stamp >= targetStamp && (!after || sample.stamp < after.stamp)) after = sample;
  }
  if (!before) return after;
  if (!after) return before;
  if (before.stamp === after.stamp) return before;

  const ratio = (targetStamp - before.stamp) / (after.stamp - before.stamp);
  const orientation = before.orientation.clone().slerp(after.orientation, ratio);
  return {
    parentFrame: before.parentFrame,
    childFrame: before.childFrame,
    position: before.position.clone().lerp(after.position, ratio),
    orientation,
  };
};

const findFrameTransform = (transforms, sourceFrame, targetFrame, targetStamp = null) => {
  const source = normalizeFrameId(sourceFrame);
  const target = normalizeFrameId(targetFrame);
  if (!source || !target) return null;
  if (source === target) return identityTransform();

  const graph = new Map();
  const addEdge = (from, to, transform) => {
    const edges = graph.get(from) || [];
    edges.push({ frame: to, transform });
    graph.set(from, edges);
  };

  transforms.forEach((samples) => {
    const selected = transformAtStamp(samples, targetStamp);
    if (!selected) return;
    const { parentFrame, childFrame, position, orientation } = selected;
    const parentFromChild = { position, orientation };
    addEdge(childFrame, parentFrame, parentFromChild);
    addEdge(parentFrame, childFrame, inverseTransform(parentFromChild));
  });

  const queue = [{ frame: source, transform: identityTransform() }];
  const visited = new Set([source]);
  while (queue.length) {
    const current = queue.shift();
    for (const edge of graph.get(current.frame) || []) {
      if (visited.has(edge.frame)) continue;
      const transform = composeTransforms(edge.transform, current.transform);
      if (edge.frame === target) return transform;
      visited.add(edge.frame);
      queue.push({ frame: edge.frame, transform });
    }
  }

  return null;
};

export const OdomProvider = ({ children }) => {
  const ros = useContext(RosContext);
  const { topics, fixedFrame, availableFrames } = useContext(TopicsContext);
  const [odomData, setOdomData] = useState(null);
  const [transformRevision, setTransformRevision] = useState(0);
  const transformsRef = useRef(new Map());
  const rawOdomRef = useRef(null);
  const targetFrameRef = useRef("");
  const recomputeOdomRef = useRef(() => {});

  const targetFrame = fixedFrame
    || ["map", "odom", "base_link"].find((frame) => availableFrames.includes(frame))
    || rawOdomRef.current?.frameId
    || "base_link";
  targetFrameRef.current = normalizeFrameId(targetFrame);

  const transformPose = useCallback((position, orientation, sourceFrame, target = targetFrameRef.current, stamp = null) => {
    const frameTransform = findFrameTransform(
      transformsRef.current,
      sourceFrame,
      target,
      stampToNanoseconds(stamp)
    );
    if (!frameTransform) return null;

    const transformedPosition = new THREE.Vector3(position.x, position.y, position.z)
      .applyQuaternion(frameTransform.orientation)
      .add(frameTransform.position);
    const transformedOrientation = frameTransform.orientation.clone().multiply(
      new THREE.Quaternion(orientation.x, orientation.y, orientation.z, orientation.w)
    );

    return {
      frameId: normalizeFrameId(target),
      position: {
        x: transformedPosition.x,
        y: transformedPosition.y,
        z: transformedPosition.z,
      },
      orientation: {
        x: transformedOrientation.x,
        y: transformedOrientation.y,
        z: transformedOrientation.z,
        w: transformedOrientation.w,
      },
    };
  }, []);

  recomputeOdomRef.current = () => {
    const raw = rawOdomRef.current;
    if (!raw) return;
    const transformed = transformPose(raw.position, raw.orientation, raw.frameId);
    setOdomData(transformed || {
      ...raw,
      frameId: normalizeFrameId(raw.frameId),
      transformAvailable: normalizeFrameId(raw.frameId) === targetFrameRef.current,
    });
  };

  useEffect(() => {
    if (!ros) return undefined;

    const transforms = transformsRef.current;
    transforms.clear();
    const odomListener = new ROSLIB.Topic({
      ros,
      name: topics.odometry,
      messageType: "nav_msgs/msg/Odometry",
    });
    const tfListener = new ROSLIB.Topic({
      ros,
      name: topics.tf,
      messageType: "tf2_msgs/TFMessage",
    });
    const tfStaticListener = new ROSLIB.Topic({
      ros,
      name: topics.tfStatic,
      messageType: "tf2_msgs/TFMessage",
    });

    const receiveTransforms = (message, isStatic = false) => {
      message.transforms.forEach((transform) => {
        const { translation, rotation } = transform.transform;
        const parentFrame = normalizeFrameId(transform.header?.frame_id);
        const childFrame = normalizeFrameId(transform.child_frame_id);
        if (!parentFrame || !childFrame) return;
        const sample = {
          parentFrame,
          childFrame,
          position: new THREE.Vector3(translation.x, translation.y, translation.z),
          orientation: new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w),
          stamp: stampToNanoseconds(transform.header?.stamp) ?? 0,
          isStatic,
        };
        const history = transforms.get(childFrame) || [];
        if (isStatic) {
          transforms.set(childFrame, [sample]);
        } else {
          const existingIndex = history.findIndex((entry) => entry.stamp === sample.stamp);
          if (existingIndex >= 0) history[existingIndex] = sample;
          else history.push(sample);
          history.sort((a, b) => a.stamp - b.stamp);
          // Keep enough recent TF samples to bracket delayed sensor messages.
          if (history.length > 400) history.splice(0, history.length - 400);
          transforms.set(childFrame, history);
        }
      });
      setTransformRevision((revision) => revision + 1);
      recomputeOdomRef.current();
    };

    odomListener.subscribe((message) => {
      const { position, orientation } = message.pose.pose;
      rawOdomRef.current = {
        frameId: normalizeFrameId(message.header?.frame_id),
        position: { x: position.x, y: position.y, z: position.z },
        orientation: {
          x: orientation.x,
          y: orientation.y,
          z: orientation.z,
          w: orientation.w,
        },
      };
      recomputeOdomRef.current();
    });
    tfListener.subscribe(receiveTransforms);
    tfStaticListener.subscribe((message) => receiveTransforms(message, true));

    return () => {
      odomListener.unsubscribe();
      tfListener.unsubscribe();
      tfStaticListener.unsubscribe();
      transforms.clear();
    };
  }, [ros, topics.odometry, topics.tf, topics.tfStatic]);

  useEffect(() => {
    recomputeOdomRef.current();
  }, [targetFrame]);

  return (
    <OdomContext.Provider value={{ odomData, transformPose, transformRevision }}>
      {children}
    </OdomContext.Provider>
  );
};

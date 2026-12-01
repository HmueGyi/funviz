import React, { createContext, useEffect, useRef, useCallback, useContext } from "react";
import ROSLIB from "roslib";
import * as THREE from "three";
import { TopicsContext } from "./TopicsContext";

export const TFContext = createContext({ frameIds: [] });

export const TFProvider = ({ ros, sceneRef, fixedFrame, transformPose, transformRevision, showTfFrames = false, children }) => {
  const tfGroupsRef = useRef({});
  const knownFrameIdsRef = useRef(new Set());
  const rawTransformsRef = useRef(new Map());
  const showTfFramesRef = useRef(showTfFrames);
  const [frameIds, setFrameIds] = React.useState([]);
  const { topics } = useContext(TopicsContext);

  const addFrameIds = (transforms) => {
    let changed = false;
    transforms.forEach(({ header, child_frame_id }) => {
      [header?.frame_id, child_frame_id].filter(Boolean).forEach((frameId) => {
        const normalized = frameId.replace(/^\//, "");
        if (!knownFrameIdsRef.current.has(normalized)) {
          knownFrameIdsRef.current.add(normalized);
          changed = true;
        }
      });
    });
    if (changed) setFrameIds(Array.from(knownFrameIdsRef.current));
  };

  const applyFrameTransform = useCallback((transform) => {
    const { translation, rotation } = transform.transform;
    const group = tfGroupsRef.current[transform.child_frame_id];
    if (!group) return;

    const pose = typeof transformPose === "function"
      ? transformPose(
        translation,
        rotation,
        transform.header?.frame_id,
        fixedFrame
      )
      : null;
    if (pose) {
      group.position.set(pose.position.x, pose.position.y, pose.position.z);
      group.quaternion.set(
        pose.orientation.x,
        pose.orientation.y,
        pose.orientation.z,
        pose.orientation.w
      );
    } else {
      group.position.set(translation.x, translation.y, translation.z);
      group.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    }
  }, [fixedFrame, transformPose]);

  useEffect(() => {
    rawTransformsRef.current.forEach(applyFrameTransform);
  }, [applyFrameTransform, transformRevision]);

  useEffect(() => {
    if (!ros) return;

    // Dynamic transform listener
    const tfListener = new ROSLIB.Topic({
      ros,
      name: topics.tf,
      messageType: "tf2_msgs/TFMessage",
    });

    tfListener.subscribe((message) => {
      addFrameIds(message.transforms);
      message.transforms.forEach((transform) => {
        const { child_frame_id } = transform;
        rawTransformsRef.current.set(child_frame_id, transform);

        // Manage TF groups in the scene
        if (!tfGroupsRef.current[child_frame_id]) {
          const group = new THREE.Group();
          group.visible = showTfFramesRef.current;
          tfGroupsRef.current[child_frame_id] = group;

          // Add AxesHelper for visualizing the orientation
          const axesHelper = new THREE.AxesHelper(0.3); // Length of the axes
          group.add(axesHelper);

          if (sceneRef.current) {
            sceneRef.current.add(group);
          }
        }

        applyFrameTransform(transform);
      });
    });

    // Static transform listener
    const tfStaticListener = new ROSLIB.Topic({
      ros,
      name: topics.tfStatic,
      messageType: "tf2_msgs/TFMessage",
    });

    tfStaticListener.subscribe((message) => {
      addFrameIds(message.transforms);
      message.transforms.forEach((transform) => {
        const { child_frame_id } = transform;
        rawTransformsRef.current.set(child_frame_id, transform);

        // Manage TF groups in the scene
        if (!tfGroupsRef.current[child_frame_id]) {
          const group = new THREE.Group();
          group.visible = showTfFramesRef.current;
          tfGroupsRef.current[child_frame_id] = group;

          // Add AxesHelper for visualizing the orientation
          const axesHelper = new THREE.AxesHelper(0.3); // Length of the axes
          group.add(axesHelper);

          if (sceneRef.current) {
            sceneRef.current.add(group);
          }
        }

        applyFrameTransform(transform);
      });
    });

    return () => {
      tfListener.unsubscribe();
      tfStaticListener.unsubscribe();
    };
  }, [ros, sceneRef, topics.tf, topics.tfStatic, applyFrameTransform]);

  useEffect(() => {
    showTfFramesRef.current = showTfFrames;
    Object.values(tfGroupsRef.current).forEach((group) => {
      group.visible = showTfFrames;
    });
  }, [showTfFrames]);

  // Function to get specific TF frame data
  const getTFFrameData = useCallback(
    (frameId) => {
      const frame = tfGroupsRef.current[frameId];
      if (frame) {
        return {
          position: frame.position,
          quaternion: frame.quaternion,
        };
      }
      return null;
    },
    [tfGroupsRef]
  );

  return (
    <TFContext.Provider value={{ tfGroupsRef, getTFFrameData, frameIds }}>
      {children}
    </TFContext.Provider>
  );
};

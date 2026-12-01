import './App.css';
import { useCallback, useContext, useEffect, useRef, useState } from "react";

import NavPanel from "./components/NavPanel";
import { RosContext } from "./context/RosContext";
import VirtualJoystick from "./context/VirtualJoystick";
import { LidarContext } from "./context/LidarContext";
import { CameraContext } from "./context/CameraContext";
import { MapContext } from "./context/MapContext";
import { TFProvider } from "./context/TFContext";
import { OdomContext } from "./context/OdomContext"
import { TopicsContext } from "./context/TopicsContext";
import { Routes, Route, Navigate } from "react-router-dom";
import ProgrammingSession from "./pages/ProgrammingSession";

import * as THREE from "three";
import ROSLIB from "roslib";
import robotIconUrl from "./icons/robot.svg";
import initialPoseIconUrl from "./icons/init_pose.svg";

const normalizeFrameId = (frameId) => (frameId || "").replace(/^\//, "");

function Visualizer() {
  const ros = useContext(RosContext);
  const { topics, fixedFrame, setFixedFrame, availableFrames } = useContext(TopicsContext);
  const { lidarData, lidarFrameId } = useContext(LidarContext);
  const {
    cameraPosition,
    setCameraPosition,
    startDrag,
    updateDrag,
    endDrag,
    cameraRotation,
    setCameraRotation,
    cameraDistance,
    setCameraDistance,
    panByScreenDelta,
  } = useContext(CameraContext);

  const mountRef = useRef();
  const cameraRef = useRef(null);
  const sceneRef = useRef(null);
  const lidarPointsRef = useRef([]);
  const [sceneReady, setSceneReady] = useState(false);
  const [rosConnected, setRosConnected] = useState(Boolean(ros?.isConnected));
  const [showTfFrames, setShowTfFrames] = useState(false);
  const [navPanelWidth, setNavPanelWidth] = useState(266);
  const [navPanelOpen, setNavPanelOpen] = useState(true);

  const { mapData } = useContext(MapContext);
  const mapMeshRef = useRef(null);
  const mapSourcePoseRef = useRef(null);
  const { odomData, transformPose, transformRevision } = useContext(OdomContext);

  const actionFrame = fixedFrame
    || ["map", "odom", "base_link"].find((frame) => availableFrames.includes(frame))
    || "base_link";

  const goalStartRef = useRef(null);
  const goalMarkerRef = useRef(null);
  const robotMarkerRef = useRef(null);
  const robotPoseRef = useRef(null);
  const navigationPathRef = useRef(null);
  const poseMarkerTargetRef = useRef(null);
  const actionMessageHandlerRef = useRef(null);
  const pinchDistanceRef = useRef(null);
  const lastTouchPositionRef = useRef(null);
  const lastPanCenterRef = useRef(null);
  const cameraInitializedFromOdomRef = useRef(false);
  const userMovedCameraRef = useRef(false);
  const lastCenteredFrameRef = useRef(null);
  const [goPoseMode, setGoPoseMode] = useState(false);
  const [initialPoseMode, setInitialPoseMode] = useState(false);
  const [pathMode, setPathMode] = useState(false);
  const [pathPoints, setPathPoints] = useState([]);
  const [navigationPath, setNavigationPath] = useState(null);
  const [goalStatus, setGoalStatus] = useState("");

  useEffect(() => () => {
    if (actionMessageHandlerRef.current && ros?.socket) {
      ros.socket.removeEventListener("message", actionMessageHandlerRef.current);
    }
  }, [ros]);

  const clearGoalMarker = useCallback(() => {
    if (!goalMarkerRef.current || !sceneRef.current) return;
    sceneRef.current.remove(goalMarkerRef.current);
    goalMarkerRef.current.traverse((object) => {
      object.geometry?.dispose();
      object.material?.dispose();
    });
    goalMarkerRef.current = null;
    poseMarkerTargetRef.current = null;
  }, []);

  useEffect(() => {
    const target = poseMarkerTargetRef.current;
    if (target && odomData?.position
      && Math.hypot(odomData.position.x - target.x, odomData.position.y - target.y) <= 0.25) {
      clearGoalMarker();
    }
  }, [clearGoalMarker, odomData]);

  useEffect(() => {
    if (!sceneRef.current || pathPoints.length === 0) return undefined;
    const points = pathPoints.map(({ x, y }) => new THREE.Vector3(x, y, 0.24));
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0x62cbe8, linewidth: 2 }));
    const markers = points.map((point) => {
      const marker = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: 0x62cbe8 }));
      marker.position.copy(point);
      sceneRef.current.add(marker);
      return marker;
    });
    sceneRef.current.add(line);
    return () => {
      sceneRef.current?.remove(line);
      line.geometry.dispose();
      line.material.dispose();
      markers.forEach((marker) => {
        sceneRef.current?.remove(marker);
        marker.geometry.dispose();
        marker.material.dispose();
      });
    };
  }, [pathPoints, sceneReady]);

  useEffect(() => {
    if (!sceneReady || !sceneRef.current) return undefined;
    const loader = new THREE.TextureLoader();
    loader.load(robotIconUrl, (texture) => {
      const marker = new THREE.Mesh(
        new THREE.PlaneGeometry(0.55, 0.55),
        new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: THREE.DoubleSide })
      );
      marker.position.z = 0.18;
      marker.renderOrder = 15;
      robotMarkerRef.current = marker;
      sceneRef.current?.add(marker);
      if (robotPoseRef.current) {
        marker.position.set(robotPoseRef.current.position.x, robotPoseRef.current.position.y, 0.18);
        marker.rotation.z = robotPoseRef.current.yaw - Math.PI / 2;
      }
    });
    return () => {
      if (robotMarkerRef.current) {
        sceneRef.current?.remove(robotMarkerRef.current);
        robotMarkerRef.current.geometry.dispose();
        robotMarkerRef.current.material.map?.dispose();
        robotMarkerRef.current.material.dispose();
        robotMarkerRef.current = null;
      }
    };
  }, [sceneReady]);

  useEffect(() => {
    if (!odomData?.position || !odomData?.orientation) return;
    const { x, y, z, w } = odomData.orientation;
    const yaw = Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
    robotPoseRef.current = { position: odomData.position, yaw };
    if (robotMarkerRef.current) {
      robotMarkerRef.current.position.set(odomData.position.x, odomData.position.y, 0.18);
      // The SVG points up (+Y), while ROS yaw zero points along +X.
      robotMarkerRef.current.rotation.z = yaw - Math.PI / 2;
    }
  }, [odomData]);

  useEffect(() => {
    if (!ros || !topics.path) return undefined;
    const pathTopic = new ROSLIB.Topic({
      ros,
      name: topics.path,
      messageType: "nav_msgs/msg/Path",
    });
    pathTopic.subscribe((message) => setNavigationPath(message));
    return () => pathTopic.unsubscribe();
  }, [ros, topics.path]);

  useEffect(() => {
    if (navigationPathRef.current && sceneRef.current) {
      sceneRef.current.remove(navigationPathRef.current);
      navigationPathRef.current.geometry.dispose();
      navigationPathRef.current.material.dispose();
      navigationPathRef.current = null;
    }
    if (!sceneReady || !sceneRef.current || !navigationPath?.poses?.length) return undefined;

    const points = navigationPath.poses.map((poseStamped) => {
      const pose = poseStamped.pose;
      const frameId = poseStamped.header?.frame_id || navigationPath.header?.frame_id;
      const transformed = transformPose(pose.position, pose.orientation, frameId, actionFrame);
      const sameFrame = normalizeFrameId(frameId) === normalizeFrameId(actionFrame);
      const position = transformed?.position || (sameFrame ? pose.position : null);
      if (!position) return null;
      return new THREE.Vector3(position.x, position.y, 0.12);
    }).filter(Boolean);
    if (points.length < 2) return undefined;

    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({ color: 0x42d8e8, linewidth: 2 });
    const line = new THREE.Line(geometry, material);
    line.renderOrder = 12;
    sceneRef.current.add(line);
    navigationPathRef.current = line;

    return () => {
      sceneRef.current?.remove(line);
      geometry.dispose();
      material.dispose();
      if (navigationPathRef.current === line) navigationPathRef.current = null;
    };
  }, [actionFrame, navigationPath, sceneReady, transformPose, transformRevision]);

  useEffect(() => {
    if (!ros) {
      setRosConnected(false);
      return undefined;
    }

    const handleConnection = () => setRosConnected(true);
    const handleDisconnect = () => setRosConnected(false);

    ros.on("connection", handleConnection);
    ros.on("close", handleDisconnect);
    ros.on("error", handleDisconnect);
    setRosConnected(Boolean(ros.isConnected));

    return () => {
      ros.off("connection", handleConnection);
      ros.off("close", handleDisconnect);
      ros.off("error", handleDisconnect);
    };
  }, [ros]);

  // Map Visualization Effect
  useEffect(() => {
    if (!mapData?.info || !sceneReady || !sceneRef.current) return;

    const { width, height, resolution, origin } = mapData.info;
    const pixels = new Uint8Array(width * height * 4);
    mapData.data.forEach((value, index) => {
      const offset = index * 4;
      if (value < 0) {
        pixels.set([113, 128, 119, 90], offset);
      } else if (value === 0) {
        pixels.set([42, 52, 48, 36], offset);
      } else {
        pixels.set([205, 221, 192, 220], offset);
      }
    });

    const mapTexture = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat);
    mapTexture.magFilter = THREE.NearestFilter;
    mapTexture.minFilter = THREE.NearestFilter;
    mapTexture.generateMipmaps = false;
    mapTexture.unpackAlignment = 1;
    mapTexture.needsUpdate = true;

    const mapGeometry = new THREE.PlaneGeometry(width * resolution, height * resolution);
    const mapMaterial = new THREE.MeshBasicMaterial({
      map: mapTexture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mapMesh = new THREE.Mesh(mapGeometry, mapMaterial);
    const yaw = origin?.orientation
      ? Math.atan2(
        2 * (origin.orientation.w * origin.orientation.z + origin.orientation.x * origin.orientation.y),
        1 - 2 * (origin.orientation.y ** 2 + origin.orientation.z ** 2)
      )
      : 0;
    const centerX = width * resolution / 2;
    const centerY = height * resolution / 2;
    const originPosition = origin?.position || { x: 0, y: 0, z: 0 };
    const sourceOrientation = origin?.orientation || { x: 0, y: 0, z: 0, w: 1 };
    mapSourcePoseRef.current = {
      position: {
        x: originPosition.x + Math.cos(yaw) * centerX - Math.sin(yaw) * centerY,
        y: originPosition.y + Math.sin(yaw) * centerX + Math.cos(yaw) * centerY,
        z: originPosition.z || 0,
      },
      orientation: sourceOrientation,
      frameId: mapData.header?.frame_id || "",
    };
    mapMesh.renderOrder = -10;

    if (mapMeshRef.current) {
      sceneRef.current.remove(mapMeshRef.current);
      mapMeshRef.current.geometry.dispose();
      mapMeshRef.current.material.map.dispose();
      mapMeshRef.current.material.dispose();
    }
    sceneRef.current.add(mapMesh);
    mapMeshRef.current = mapMesh;
  }, [mapData, sceneReady]);

  useEffect(() => {
    const mapMesh = mapMeshRef.current;
    const sourcePose = mapSourcePoseRef.current;
    if (!mapMesh || !sourcePose) return;

    const pose = transformPose(
      sourcePose.position,
      sourcePose.orientation,
      sourcePose.frameId,
      actionFrame
    ) || sourcePose;
    const { x, y, z } = pose.position;
    const { x: qx, y: qy, z: qz, w: qw } = pose.orientation;
    mapMesh.position.set(x, y, z - 0.2);
    mapMesh.rotation.z = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy ** 2 + qz ** 2));
  }, [actionFrame, mapData, transformPose, transformRevision]);

  // Scene Initialization
  useEffect(() => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x202728);
    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    cameraRef.current = camera;
    sceneRef.current = scene;
    setSceneReady(true);

    const renderer = new THREE.WebGLRenderer();
    renderer.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
    mountRef.current.appendChild(renderer.domElement);

    const gridHelper = new THREE.GridHelper(8, 8, 0x53615a, 0x39443f);
    gridHelper.rotation.x = Math.PI / 2;
    gridHelper.position.set(0, 0, 0);
    gridHelper.renderOrder = -5;
    scene.add(gridHelper);

    const handleResize = () => {
      const { clientWidth, clientHeight } = mountRef.current;
      if (!clientWidth || !clientHeight) return;
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(clientWidth, clientHeight);
    };
    window.addEventListener("resize", handleResize);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(mountRef.current);

    const lidarGeometry = new THREE.BufferGeometry();
    const lidarMaterial = new THREE.PointsMaterial({ color: 0xff0000, size: 0.05 });
    const lidarPoints = new THREE.Points(lidarGeometry, lidarMaterial);
    lidarPoints.renderOrder = 10;
    scene.add(lidarPoints);
    lidarPointsRef.current = lidarGeometry;

    let animationFrameId;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animationFrameId);
      scene.traverse((object) => {
        object.geometry?.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.filter(Boolean).forEach((material) => {
          material.map?.dispose();
          material.dispose();
        });
      });
      renderer.domElement.remove();
      renderer.dispose();
      mapMeshRef.current = null;
      sceneRef.current = null;
      resizeObserver.disconnect();
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  useEffect(() => {
    if (lidarPointsRef.current && lidarData.length > 0) {
      const sensorPose = lidarFrameId
        ? transformPose(
          { x: 0, y: 0, z: 0 },
          { x: 0, y: 0, z: 0, w: 1 },
          lidarFrameId,
          actionFrame
        )
        : null;
      const sensorOrientation = sensorPose
        ? new THREE.Quaternion(
          sensorPose.orientation.x,
          sensorPose.orientation.y,
          sensorPose.orientation.z,
          sensorPose.orientation.w
        )
        : null;
      const sensorPosition = sensorPose
        ? new THREE.Vector3(sensorPose.position.x, sensorPose.position.y, sensorPose.position.z)
        : new THREE.Vector3();
      const positions = new Float32Array(lidarData.length * 3);
      lidarData.forEach((point, index) => {
        const fixedPoint = new THREE.Vector3(point.x, point.y, point.z);
        if (sensorOrientation) fixedPoint.applyQuaternion(sensorOrientation);
        fixedPoint.add(sensorPosition);
        positions.set([fixedPoint.x, fixedPoint.y, fixedPoint.z + 0.15], index * 3);
      });
      lidarPointsRef.current.setAttribute(
        "position",
        new THREE.BufferAttribute(positions, 3)
      );
      lidarPointsRef.current.computeBoundingSphere();
    }
  }, [actionFrame, lidarData, lidarFrameId, transformPose, transformRevision]);

  useEffect(() => {
    const camera = cameraRef.current;
    if (camera) {
      camera.position.set(cameraPosition.x, cameraPosition.y, cameraDistance);
      camera.rotation.set(0, 0, cameraRotation.z);
    }

    if (odomData) {
      const { position } = odomData;

      if (!cameraInitializedFromOdomRef.current) {
        cameraInitializedFromOdomRef.current = true;
        if (!userMovedCameraRef.current) {
          setCameraPosition({ x: position.x, y: position.y, z: cameraPosition.z });
        }
      }
    }
  }, [cameraPosition, cameraRotation, cameraDistance, odomData, setCameraPosition]);

  useEffect(() => {
    if (!actionFrame) return;
    if (lastCenteredFrameRef.current === actionFrame) return;
    if (userMovedCameraRef.current && lastCenteredFrameRef.current === null) {
      lastCenteredFrameRef.current = actionFrame;
      return;
    }

    if (actionFrame === normalizeFrameId(mapData?.header?.frame_id) && mapData?.info) {
      const { width, height, resolution, origin } = mapData.info;
      const yaw = origin?.orientation
        ? Math.atan2(
          2 * (origin.orientation.w * origin.orientation.z + origin.orientation.x * origin.orientation.y),
          1 - 2 * (origin.orientation.y ** 2 + origin.orientation.z ** 2)
        )
        : 0;
      const centerX = width * resolution / 2;
      const centerY = height * resolution / 2;
      const originPosition = origin?.position || { x: 0, y: 0 };
      setCameraPosition({
        x: originPosition.x + Math.cos(yaw) * centerX - Math.sin(yaw) * centerY,
        y: originPosition.y + Math.sin(yaw) * centerX + Math.cos(yaw) * centerY,
        z: cameraPosition.z,
      });
      lastCenteredFrameRef.current = actionFrame;
    } else if (actionFrame === normalizeFrameId(odomData?.frameId)) {
      setCameraPosition({ x: 0, y: 0, z: cameraPosition.z });
      lastCenteredFrameRef.current = actionFrame;
    } else if (actionFrame === "base_link" && odomData?.position) {
      setCameraPosition({
        x: odomData.position.x,
        y: odomData.position.y,
        z: cameraPosition.z,
      });
      lastCenteredFrameRef.current = actionFrame;
    }
  }, [actionFrame, cameraPosition.z, mapData, odomData, setCameraPosition]);

  const getWorldPoint = (event) => {
    if (!cameraRef.current || !mountRef.current) return null;
    const bounds = mountRef.current.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, cameraRef.current);
    return raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
  };

  const updateGoalMarker = (start, end) => {
    if (!sceneRef.current) return;
    if (goalMarkerRef.current) {
      sceneRef.current.remove(goalMarkerRef.current);
      goalMarkerRef.current.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
    }
    const direction = new THREE.Vector3(end.x - start.x, end.y - start.y, 0);
    const length = Math.max(direction.length(), 0.02);
    direction.normalize();
    const marker = new THREE.ArrowHelper(
      direction,
      new THREE.Vector3(start.x, start.y, 0.22),
      length,
      0xc9ef74,
      Math.min(0.35, length * 0.35),
      Math.min(0.22, length * 0.22)
    );
    marker.renderOrder = 20;
    sceneRef.current.add(marker);
    goalMarkerRef.current = marker;
  };

  const handleCanvasMouseDown = (event) => {
    if (!goPoseMode && !initialPoseMode && !pathMode) {
      userMovedCameraRef.current = true;
      startDrag(event);
      return;
    }
    event.preventDefault();
    if (pathMode) return;
    goalStartRef.current = getWorldPoint(event);
    if (goalStartRef.current) updateGoalMarker(goalStartRef.current, goalStartRef.current);
  };

  const handleCanvasMouseMove = (event) => {
    if ((goPoseMode || initialPoseMode) && goalStartRef.current) {
      const current = getWorldPoint(event);
      if (current) updateGoalMarker(goalStartRef.current, current);
      return;
    }
    updateDrag(event);
  };

  const handleCanvasMouseUp = (event) => {
    if (pathMode) {
      const point = getWorldPoint(event);
      if (point) setPathPoints((points) => [...points, { x: point.x, y: point.y }]);
      return;
    }
    if (initialPoseMode && goalStartRef.current) {
      const start = goalStartRef.current;
      const end = getWorldPoint(event);
      goalStartRef.current = null;
      if (!end || !ros?.isConnected) { setGoalStatus("ROS connection unavailable"); return; }
      const yaw = Math.atan2(end.y - start.y, end.x - start.x);
      const publisher = new ROSLIB.Topic({ ros, name: topics.initialPose, messageType: "geometry_msgs/msg/PoseWithCovarianceStamped" });
      publisher.publish(new ROSLIB.Message({ header: { stamp: { sec: 0, nanosec: 0 }, frame_id: actionFrame }, pose: { pose: { position: { x: start.x, y: start.y, z: 0 }, orientation: { x: 0, y: 0, z: Math.sin(yaw / 2), w: Math.cos(yaw / 2) } }, covariance: Array(36).fill(0) } }));
      publisher.unadvertise();
      poseMarkerTargetRef.current = { x: start.x, y: start.y };
      if (odomData?.position && Math.hypot(odomData.position.x - start.x, odomData.position.y - start.y) <= 0.25) clearGoalMarker();
      setGoalStatus(`Initial pose published to ${topics.initialPose}`);
      setInitialPoseMode(false);
      return;
    }
    if (!goPoseMode || !goalStartRef.current) {
      endDrag();
      return;
    }

    const start = goalStartRef.current;
    const end = getWorldPoint(event);
    goalStartRef.current = null;
    if (!end) return;

    if (!ros?.isConnected) {
      setGoalStatus("ROS connection unavailable");
      return;
    }

    const yaw = Math.atan2(end.y - start.y, end.x - start.x);
    poseMarkerTargetRef.current = { x: start.x, y: start.y };
    if (odomData?.position && Math.hypot(odomData.position.x - start.x, odomData.position.y - start.y) <= 0.25) clearGoalMarker();
    const socket = ros.socket;
    if (!socket?.addEventListener) {
      setGoalStatus("ROS connection does not support action goals");
      return;
    }

    if (actionMessageHandlerRef.current) {
      socket.removeEventListener("message", actionMessageHandlerRef.current);
    }

    const goalId = `funviz-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const actionName = "/navigate_to_pose";
    const actionMessageHandler = (event) => {
      if (typeof event.data !== "string") return;
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      if (message.id !== goalId || message.action !== actionName) return;

      if (message.op === "action_feedback") {
        setGoalStatus("Navigation in progress");
      } else if (message.op === "action_result") {
        socket.removeEventListener("message", actionMessageHandler);
        actionMessageHandlerRef.current = null;
        if (message.result && message.status === 4) {
          setGoalStatus("Navigation succeeded");
          clearGoalMarker();
        } else if (message.result && message.status === 5) {
          setGoalStatus("Navigation canceled");
        } else {
          setGoalStatus(`Navigation failed: ${message.values || "goal rejected"}`);
        }
        setGoPoseMode(false);
      }
    };

    actionMessageHandlerRef.current = actionMessageHandler;
    socket.addEventListener("message", actionMessageHandler);
    setGoalStatus("Goal submitted; waiting for navigation feedback");
    ros.callOnConnection({
      op: "send_action_goal",
      id: goalId,
      action: actionName,
      action_type: "nav2_msgs/action/NavigateToPose",
      args: {
        pose: {
          header: { stamp: { sec: 0, nanosec: 0 }, frame_id: actionFrame },
          pose: {
            position: { x: start.x, y: start.y, z: 0 },
            orientation: {
              x: 0,
              y: 0,
              z: Math.sin(yaw / 2),
              w: Math.cos(yaw / 2),
            },
          },
        },
        behavior_tree: "",
      },
      feedback: true,
    });
  };

  const submitPath = () => {
    if (pathPoints.length < 2) { setGoalStatus("Draw at least two path points"); return; }
    if (!ros?.isConnected) { setGoalStatus("ROS connection unavailable"); return; }
    if (!ros.socket?.addEventListener) { setGoalStatus("ROS connection does not support action goals"); return; }
    const poses = pathPoints.map((point, index) => {
      const next = pathPoints[index + 1] || point;
      const previous = pathPoints[index - 1] || point;
      const yaw = Math.atan2(next.y - previous.y, next.x - previous.x);
      return { header: { stamp: { sec: 0, nanosec: 0 }, frame_id: actionFrame }, pose: { position: { x: point.x, y: point.y, z: 0 }, orientation: { x: 0, y: 0, z: Math.sin(yaw / 2), w: Math.cos(yaw / 2) } } };
    });
    ros.callOnConnection({ op: "send_action_goal", id: `funviz-path-${Date.now()}`, action: "/follow_waypoints", action_type: "nav2_msgs/action/FollowWaypoints", args: { poses }, feedback: true });
    setGoalStatus(`Path with ${poses.length} waypoints submitted`);
    setPathPoints([]);
    setPathMode(false);
  };

  const handleCanvasLeave = () => {
    if (goalStartRef.current) {
      goalStartRef.current = null;
      if (goalMarkerRef.current && sceneRef.current) {
        clearGoalMarker();
      }
    }
    endDrag();
  };

  const handleWheelZoom = (event) => {
    setCameraDistance((distance) => THREE.MathUtils.clamp(
      distance * Math.exp(event.deltaY * 0.001),
      1.5,
      50
    ));
  };

  const handleTouchStart = (event) => {
    const touches = event.touches;
    userMovedCameraRef.current = true;
    if (touches.length === 1) {
      lastTouchPositionRef.current = {
        x: touches[0].clientX,
        y: touches[0].clientY,
      };
    } else if (touches.length === 2) {
      pinchDistanceRef.current = Math.hypot(
        touches[0].clientX - touches[1].clientX,
        touches[0].clientY - touches[1].clientY
      );
    } else if (touches.length >= 3) {
      lastPanCenterRef.current = getTouchCenter(touches);
    }
  };

  const handleTouchMove = (event) => {
    const touches = event.touches;
    if (touches.length === 1 && lastTouchPositionRef.current) {
      const current = { x: touches[0].clientX, y: touches[0].clientY };
      const deltaX = current.x - lastTouchPositionRef.current.x;
      setCameraRotation((rotation) => ({ z: rotation.z - deltaX * 0.01 }));
      lastTouchPositionRef.current = current;
    } else if (touches.length === 2) {
      const nextDistance = Math.hypot(
        touches[0].clientX - touches[1].clientX,
        touches[0].clientY - touches[1].clientY
      );
      if (pinchDistanceRef.current) {
        const zoomFactor = pinchDistanceRef.current / Math.max(nextDistance, 1);
        setCameraDistance((distance) => THREE.MathUtils.clamp(distance * zoomFactor, 1.5, 50));
      }
      pinchDistanceRef.current = nextDistance;
    } else if (touches.length >= 3) {
      const current = getTouchCenter(touches);
      if (lastPanCenterRef.current) {
        const deltaX = current.x - lastPanCenterRef.current.x;
        const deltaY = current.y - lastPanCenterRef.current.y;
        panByScreenDelta(deltaX, deltaY);
      }
      lastPanCenterRef.current = current;
    }
  };

  const handleTouchEnd = (event) => {
    pinchDistanceRef.current = null;
    lastTouchPositionRef.current = null;
    lastPanCenterRef.current = null;
    if (event.touches.length === 1) {
      lastTouchPositionRef.current = {
        x: event.touches[0].clientX,
        y: event.touches[0].clientY,
      };
    } else if (event.touches.length === 2) {
      pinchDistanceRef.current = Math.hypot(
        event.touches[0].clientX - event.touches[1].clientX,
        event.touches[0].clientY - event.touches[1].clientY
      );
    } else if (event.touches.length >= 3) {
      lastPanCenterRef.current = getTouchCenter(event.touches);
    }
  };

  const getTouchCenter = (touches) => {
    const center = Array.from(touches).reduce(
      (sum, touch) => ({ x: sum.x + touch.clientX, y: sum.y + touch.clientY }),
      { x: 0, y: 0 }
    );
    return { x: center.x / touches.length, y: center.y / touches.length };
  };

  const handleJoystickMove = ({ linear, angular }) => {
    console.log(`Linear: ${linear}, Angular: ${angular}`);
  };

  const handleJoystickEnd = () => {
    console.log("Joystick released");
  };

  return (
    <TFProvider
      ros={ros}
      sceneRef={sceneRef}
      cameraRef={cameraRef}
      fixedFrame={actionFrame}
      transformPose={transformPose}
      transformRevision={transformRevision}
      showTfFrames={showTfFrames}
    >
      <div
        className="App visualizer-shell"
        style={{
          "--nav-panel-width": `${navPanelOpen ? navPanelWidth : 0}px`,
          "--mobile-header-offset": navPanelOpen ? "126px" : "0px",
        }}
      >
        <header className="visualizer-header">
          <div className="header-title">
            <span className="header-kicker">LIVE SESSION</span>
            <h1>Robot Visualizer</h1>
          </div>
          <div className="header-tools">
            <button type="button" className={`go-pose-button${initialPoseMode ? " active" : ""}`} aria-pressed={initialPoseMode} onClick={() => { setInitialPoseMode((active) => !active); setGoPoseMode(false); setPathMode(false); setGoalStatus("Drag on the map to set initial position and heading"); }}><img className="pose-tool-icon" src={initialPoseIconUrl} alt="" aria-hidden="true" />{initialPoseMode ? "Cancel start" : "Initial Pose"}</button>
            <button type="button" className={`go-pose-button${pathMode ? " active" : ""}`} aria-pressed={pathMode} onClick={() => { setPathMode((active) => !active); setGoPoseMode(false); setInitialPoseMode(false); setPathPoints([]); setGoalStatus("Click map locations to add path waypoints"); }}><img className="pose-tool-icon monochrome-icon" src={require("./icons/path.svg").default} alt="" aria-hidden="true" />{pathMode ? "Finish path" : "Draw Path"}</button>
            {pathPoints.length > 0 && <button type="button" className="go-pose-button" onClick={submitPath}><img className="pose-tool-icon monochrome-icon" src={require("./icons/path.svg").default} alt="" aria-hidden="true" />Send Path ({pathPoints.length})</button>}
            <button
              type="button"
              className={`go-pose-button${goPoseMode ? " active" : ""}`}
              aria-pressed={goPoseMode}
              onClick={() => {
                setInitialPoseMode(false);
                setPathMode(false);
                setPathPoints([]);
                setGoPoseMode((active) => {
                  const nextMode = !active;
                  setGoalStatus(nextMode ? "Drag on the map to set position and heading" : "Pose selection cancelled");
                  return nextMode;
                });
              }}
            >
              <span className="go-pose-icon" aria-hidden="true">&#10148;</span>
              {goPoseMode ? "Cancel pose" : "Go Pose"}
            </button>
            <div className={`header-context ${rosConnected ? "connected" : "disconnected"}`}>
              <span className="context-dot" aria-hidden="true" />
              <span>{rosConnected ? "CONNECTED" : "DISCONNECTED"}</span>
              <span className="context-divider" />
              <span>{mapData ? "MAP RECEIVING" : "WAITING FOR MAP"}</span>
            </div>
            <div className="header-coordinate">
              <span>VIEW</span>
              <strong>{actionFrame.toUpperCase()} / XY TOP</strong>
            </div>
          </div>
        </header>
        <div
          className={`canvas-stage${goPoseMode || initialPoseMode || pathMode ? " pose-mode" : ""}`}
          data-camera-distance={cameraDistance}
          data-camera-rotation={cameraRotation.z}
          data-camera-x={cameraPosition.x}
          data-camera-y={cameraPosition.y}
          onMouseDown={handleCanvasMouseDown}
          onMouseMove={handleCanvasMouseMove}
          onMouseUp={handleCanvasMouseUp}
          onMouseLeave={handleCanvasLeave}
          onWheel={handleWheelZoom}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onContextMenu={(event) => event.preventDefault()}
        >
          <div className="canvas-mount" ref={mountRef} />
        </div>
        {goalStatus && <div className="goal-feedback" role="status">{goalStatus}</div>}
        <NavPanel
          ros={ros}
          fixedFrame={fixedFrame}
          setFixedFrame={setFixedFrame}
          mapData={mapData}
          odomData={odomData}
          showTfFrames={showTfFrames}
          setShowTfFrames={setShowTfFrames}
          panelWidth={navPanelWidth}
          panelOpen={navPanelOpen}
          onPanelToggle={() => setNavPanelOpen((open) => !open)}
          onPanelResize={setNavPanelWidth}
        />
        <VirtualJoystick
          ros={ros}
          velocityTopic={topics.velocity}
          onMove={handleJoystickMove}
          onEnd={handleJoystickEnd}
        />
      </div>
    </TFProvider>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Visualizer />} />
      <Route path="/programming" element={<ProgrammingSession />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;

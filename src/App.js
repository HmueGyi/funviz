import './App.css';
import { useContext, useEffect, useRef, useState } from "react";

import NavPanel from "./components/NavPanel";
import { RosContext } from "./context/RosContext";
import VirtualJoystick from "./context/VirtualJoystick";
import { LidarContext } from "./context/LidarContext";
import { CameraContext } from "./context/CameraContext";
import { MapContext } from "./context/MapContext";
import { TFProvider } from "./context/TFContext";
import { OdomContext } from "./context/OdomContext"
import { Routes, Route, Navigate } from "react-router-dom";
import ProgrammingSession from "./pages/ProgrammingSession";

import * as THREE from "three";

function Visualizer() {
  const ros = useContext(RosContext);
  const { lidarData } = useContext(LidarContext);
  const { cameraPosition, startDrag, updateDrag, endDrag, cameraRotation } = useContext(CameraContext);

  const mountRef = useRef();
  const cameraRef = useRef(null);
  const sceneRef = useRef(null);
  const lidarPointsRef = useRef([]);
  const [sceneReady, setSceneReady] = useState(false);

  const { mapData } = useContext(MapContext);
  const mapMeshRef = useRef(null);
  const { odomData } = useContext(OdomContext);

  const gridHelperRef = useRef(null);
  const camHigh = 8;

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
    const originPosition = origin?.position || { x: 0, y: 0 };

    mapMesh.position.set(
      originPosition.x + Math.cos(yaw) * centerX - Math.sin(yaw) * centerY,
      originPosition.y + Math.sin(yaw) * centerX + Math.cos(yaw) * centerY,
      -0.2
    );
    mapMesh.rotation.z = yaw;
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

  // Scene Initialization
  useEffect(() => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x202728);
    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    cameraRef.current = camera;
    sceneRef.current = scene;
    setSceneReady(true);

    const renderer = new THREE.WebGLRenderer();
    renderer.setSize(window.innerWidth, window.innerHeight);
    mountRef.current.appendChild(renderer.domElement);

    const gridHelper = new THREE.GridHelper(8, 8, 0x53615a, 0x39443f);
    gridHelper.rotation.x = Math.PI / 2;
    gridHelper.position.set(0, 0, 0);
    gridHelper.renderOrder = -5;
    scene.add(gridHelper);
    gridHelperRef.current = gridHelper;

    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", handleResize);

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
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  useEffect(() => {
    if (lidarPointsRef.current && lidarData.length > 0) {
      const positions = new Float32Array(lidarData.flatMap((point) => [point.x, point.y, point.z + 0.15]));
      lidarPointsRef.current.setAttribute(
        "position",
        new THREE.BufferAttribute(positions, 3)
      );
      lidarPointsRef.current.computeBoundingSphere();
    }
  }, [lidarData]);

  useEffect(() => {
    const camera = cameraRef.current;
    if (camera) {
      camera.position.set(cameraPosition.x, cameraPosition.y, camHigh);
      camera.rotation.set(0, 0, 0);
    }

    if (odomData) {
      const { position } = odomData;

      if (gridHelperRef.current) {
        gridHelperRef.current.position.set(position.x, position.y, 0);
        gridHelperRef.current.rotation.set(Math.PI / 2 , 0, 0);
      }

      camera.position.set(position.x, position.y, camHigh);
      camera.rotation.set(0, 0, 0);
    }
  }, [cameraPosition, cameraRotation, odomData]);

  const handleJoystickMove = ({ linear, angular }) => {
    console.log(`Linear: ${linear}, Angular: ${angular}`);
  };

  const handleJoystickEnd = () => {
    console.log("Joystick released");
  };

  return (
    <TFProvider ros={ros} sceneRef={sceneRef} cameraRef={cameraRef}>
      <div className="App visualizer-shell">
        <header className="visualizer-header">
          <div className="header-title">
            <span className="header-kicker">LIVE SESSION</span>
            <h1>Robot Visualizer</h1>
          </div>
          <div className="header-context">
            <span className="context-dot" aria-hidden="true" />
            <span>ROS 2</span>
            <span className="context-divider" />
            <span>{mapData ? "MAP RECEIVING" : "WAITING FOR MAP"}</span>
          </div>
          <div className="header-coordinate">
            <span>VIEW</span>
            <strong>XY / TOP</strong>
          </div>
        </header>
        <div
          className="canvas-stage"
          onMouseDown={startDrag}
          onMouseMove={updateDrag}
          onMouseUp={endDrag}
          onMouseLeave={endDrag}
        >
          <div className="canvas-mount" ref={mountRef} />
        </div>
        <NavPanel ros={ros} />
        <VirtualJoystick onMove={handleJoystickMove} onEnd={handleJoystickEnd} />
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

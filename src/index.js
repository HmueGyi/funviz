import React from "react";
import ReactDOM from 'react-dom/client';
import App from "./App";
import "./index.css";
import { RosProvider } from "./context/RosContext";
import { LidarProvider } from "./context/LidarContext";
import { CameraProvider } from "./context/CameraContext";
import { MapProvider } from './context/MapContext';
import { OdomProvider } from "./context/OdomContext";
import { TopicsProvider } from "./context/TopicsContext";

import { BrowserRouter } from "react-router-dom"; //navpanel

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <RosProvider>
    <TopicsProvider>
    <BrowserRouter>
      <LidarProvider>
      <CameraProvider>
        <MapProvider>
          <OdomProvider>
          
      
    <App />
      
    </OdomProvider>
      </MapProvider>
      </CameraProvider>
      </LidarProvider>
    </BrowserRouter>
    </TopicsProvider>
  </RosProvider>
);

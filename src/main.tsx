import React from "react";
import ReactDOM from "react-dom/client";
import { Provider } from "react-redux";
import App from "./App.tsx";
import "./index.css";
import { store } from "./store";
import { SocketProvider } from "./contexts/SocketProvider";
import { ThemeProvider } from "./contexts/ThemeContext";
import AuthTransitionLoader from "./components/AuthTransitionLoader";
import { initMonitoring, setMonitoringUser } from "./monitoring";

initMonitoring();
let monitoredUser: string | undefined;
store.subscribe(() => {
  const id = store.getState().auth.currentUser?.id;
  if (id !== monitoredUser) {
    monitoredUser = id;
    setMonitoringUser(id);
  }
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Provider store={store}>
      <SocketProvider>
        <ThemeProvider>
          <App />
          <AuthTransitionLoader />
        </ThemeProvider>
      </SocketProvider>
    </Provider>
  </React.StrictMode>,
);

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@mantine/core/styles.css";
import "./global.css";
import { MantineProvider, createTheme } from "@mantine/core";

// "Night shack" palette: slate ink, warm paper text, amber like a rig display.
const theme = createTheme({
  fontFamily: '"IBM Plex Sans", system-ui, sans-serif',
  fontFamilyMonospace: '"IBM Plex Mono", ui-monospace, monospace',
  primaryColor: "amber",
  primaryShade: 5,
  autoContrast: true,
  defaultRadius: 8,
  colors: {
    dark: [
      "#ECE5D3",
      "#C6CBD1",
      "#A3AEBB",
      "#8492A3",
      "#4B5C70",
      "#34455B",
      "#243344",
      "#18222F",
      "#121B26",
      "#0C131C",
    ],
    amber: [
      "#FFF6E5",
      "#FDE9C4",
      "#FAD694",
      "#F7C263",
      "#F4B34A",
      "#F2A93B",
      "#D98F23",
      "#B37318",
      "#8C5911",
      "#66400A",
    ],
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MantineProvider theme={theme} defaultColorScheme="dark">
      <App />
    </MantineProvider>
  </StrictMode>,
);

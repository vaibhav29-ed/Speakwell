import { Player } from "@remotion/player";
import { createRoot } from "react-dom/client";
import { Film } from "./Film";
createRoot(document.body).render(
  <Player
    ref={(r) => {
      (window as any).player = r;
    }}
    component={Film}
    compositionWidth={1920}
    compositionHeight={1080}
    durationInFrames={3300}
    fps={60}
  />,
);

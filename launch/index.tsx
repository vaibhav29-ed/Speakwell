import { Composition, registerRoot } from "remotion";
import { Film } from "./Film";
registerRoot(() => (
  <Composition
    id="Speakwell"
    component={Film}
    width={1920}
    height={1080}
    fps={60}
    durationInFrames={3300}
  />
));

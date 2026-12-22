import React, { CSSProperties as CSS, ReactNode } from "react";
import {
  AbsoluteFill,
  Html5Audio,
  Sequence,
  staticFile,
  spring,
  interpolate,
  useVideoConfig,
  useCurrentFrame,
  Interactive,
} from "remotion";
import { TransitionSeries } from "@remotion/transitions";
import {
  Mic,
  Check,
  Lightbulb,
  Flag,
  HardDrive,
  ShieldCheck,
  Calendar,
  Clock,
  MessageCircle,
  FileText,
  Folder,
} from "lucide-react";
const ink = "#171719",
  fog = "#f6f6f7",
  muted = "#65656d";
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const ramp = (t: number, a: number, b: number) =>
  interpolate(t, [a, b], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
const ease = (t: number, a: number, b: number) =>
  0.5 - 0.5 * Math.cos(Math.PI * ramp(t, a, b));
const pop = (t: number, d = 0) =>
  spring({ frame: t - d, fps: 60, config: { damping: 19, stiffness: 155 } });
const pos = (x: number, y: number, s = 1, r = 0): CSS => ({
  position: "absolute",
  left: x,
  top: y,
  transform: "translate(-50%,-50%) scale(" + s + ") rotate(" + r + "deg)",
});
const row: CSS = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};
const shadow = "0 32px 90px #17171918,0 3px 9px #1717190c";
const type = (fontSize: number): CSS => ({
  fontSize,
  fontWeight: 590,
  letterSpacing: "-0.062em",
  lineHeight: 1.14,
  whiteSpace: "nowrap",
});
function Typography({
  copy,
  y,
  size = 94,
  delay = 0,
  x = 960,
}: {
  copy: string;
  y: number;
  size?: number;
  delay?: number;
  x?: number;
}) {
  const t = useCurrentFrame() - delay;
  return (
    <div style={{ ...pos(x, y), ...type(size), ...row, gap: size * 0.24 }}>
      {copy.split(" ").map((word, i) => {
        const p = pop(t, i * 5);
        return (
          <div
            key={i}
            style={{
              overflow: "hidden",
              padding: "0 .06em .12em",
              margin: "0 -.06em -.12em",
            }}
          >
            <div
              style={{
                transform: "translateY(" + 115 * (1 - p) + "%)",
                filter: p < 0.95 ? "blur(" + 6 * (1 - p) + "px)" : "none",
              }}
            >
              {word}
            </div>
          </div>
        );
      })}
    </div>
  );
}
function Background({ dark = false }: { dark?: boolean }) {
  const t = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        background: dark
          ? "radial-gradient(ellipse at 50% 65%, #303035,#171719 70%)"
          : "radial-gradient(ellipse at 50% 35%,white 30%,#f1f1f3)",
      }}
    >
      {range(3).map((i) => (
        <div
          key={i}
          style={{
            ...pos(960, 540),
            width: 980 + 380 * i + 80 * Math.sin(t / 90 + i),
            aspectRatio: "1",
            borderRadius: "50%",
            border: "1px solid " + (dark ? "#ffffff0d" : "#1717190c"),
          }}
        />
      ))}
    </AbsoluteFill>
  );
}
function Camera({
  scale = 1,
  x = 0,
  y = 0,
  children,
}: {
  scale?: number;
  x?: number;
  y?: number;
  children: ReactNode;
}) {
  return (
    <AbsoluteFill
      style={{
        transform: "translate(" + x + "px," + y + "px) scale(" + scale + ")",
      }}
    >
      {children}
    </AbsoluteFill>
  );
}
function LogoReveal({
  t,
  y = 540,
  size = 200,
}: {
  t: number;
  y?: number;
  size?: number;
}) {
  const p = pop(t);
  return (
    <div
      style={{
        ...pos(960, y, p, -12 * (1 - p)),
        width: size,
        height: size,
        boxShadow: shadow,
        borderRadius: "22%",
      }}
    >
      <img width={size} src={staticFile("mark.svg")} />
      {[62, 210, 346, 144, 76].map((h, i) => (
        <div
          key={i}
          style={{
            ...pos(((112 + 72 * i) * size) / 512, size / 2),
            width: (41 * size) / 512,
            height: ((h + 42) * size) / 512,
            background: ink,
            opacity: 1 - ramp(t, 7 + i * 4, 20 + i * 4),
          }}
        />
      ))}
    </div>
  );
}
function Waveform({
  t,
  width = 840,
  amp = 90,
}: {
  t: number;
  width?: number;
  amp?: number;
}) {
  return (
    <div style={{ ...row, width, height: amp * 2 }}>
      {range(91).map((i) => (
        <div
          key={i}
          style={{
            width: width / 155,
            margin: "0 " + width * 0.0022 + "px",
            borderRadius: 12,
            background: "currentColor",
            height:
              5 +
              amp *
                Math.sin((i * Math.PI) / 90) ** 0.7 *
                (0.15 + 0.85 * Math.sin(i * 0.68 + t * 0.14) ** 2) *
                (0.38 + 1.28 * Math.sin(i * 0.135 - t * 0.07) ** 4),
          }}
        />
      ))}
    </div>
  );
}
const fragments = [
  "Send the draft",
  "Lunch at 1?",
  "New idea",
  "Call Maya",
  "Finish the page",
  "Review notes",
  "Next week",
  "Book studio",
  "Follow up",
  "Add offline support",
  "Tomorrow",
  "What if…",
  "Launch date?",
  "Plan the demo",
  "Inbox",
  "First draft",
];
function Problem() {
  const t = useCurrentFrame(),
    c = ease(t, 247, 292),
    rush = ease(t, 174, 247);
  return (
    <>
      <Background />
      <Camera scale={1 + 0.00032 * t}>
        {fragments.map((v, i) => {
          let a =
            (i * Math.PI) / 8 +
            0.08 * Math.sin(t / 60 + i) +
            rush * 0.4 +
            c * 1.5;
          const Icon = [Check, Clock, Lightbulb, MessageCircle, FileText][
            i % 5
          ];
          return (
            <div
              key={v}
              style={{
                ...pos(
                  960 + (825 + 125 * (i % 2)) * Math.cos(a) * (1 - c),
                  540 + (431 + 79 * (i % 2)) * Math.sin(a) * (1 - c),
                  pop(t, ((i * 7) % 16) * 8) * (1 - c) * (0.85 + 0.24 * rush),
                  Math.sin(a * 7 + t / 80) * 10 + c * 65,
                ),
                ...row,
                gap: 16,
                ...type(29),
                letterSpacing: "-.035em",
                padding: "22px 29px",
                borderRadius: 21,
                background: "white",
                border: "1px solid #e6e6e8",
                boxShadow: shadow,
                color: muted,
              }}
            >
              <Icon size={30} />
              {v}
            </div>
          );
        })}
      </Camera>
      <Camera scale={(1 - c) * (1 + 0.04 * rush)}>
        <Typography copy="Too many thoughts." size={130} y={460} delay={12} />
        <div style={{ color: muted }}>
          <Typography copy="Not enough time." size={130} y={605} delay={91} />
        </div>
      </Camera>
      <div
        style={{
          ...pos(960, 540, c),
          width: 40,
          height: 40,
          background: ink,
          borderRadius: 90,
        }}
      />
    </>
  );
}
function Intro() {
  const t = useCurrentFrame(),
    p = pop(t),
    q = ease(t, 158, 202),
    exit = ease(t, 266, 300);
  return (
    <>
      <Background />
      <div
        style={{ ...pos(960, 540 - 112 * p * (1 - q), 1 - q), ...row, gap: 40 }}
      >
        <Waveform t={t} width={540 * p} amp={115 * p} />
        <div
          style={{
            ...row,
            width: 40 + p * 144,
            height: 40 + p * 144,
            background: ink,
            borderRadius: 150,
          }}
        >
          <Mic size={84 * p} color="white" />
        </div>
        <Waveform t={t} width={540 * p} amp={115 * p} />
      </div>
      <div style={{ opacity: 1 - q }}>
        <Typography
          copy="What if you could just speak?"
          y={681}
          delay={44}
          size={103}
        />
      </div>
      <Camera scale={1 + exit * 16}>
        <LogoReveal t={t - 184} y={540 - 98 * ease(t, 205, 236) * (1 - exit)} />
        <div style={{ opacity: 1 - exit }}>
          <Typography copy="Speakwell" y={650} delay={211} size={118} />
        </div>
      </Camera>
    </>
  );
}
function Cursor({ x, y, t }: { x: number; y: number; t: number }) {
  return (
    <div
      style={{
        ...pos(x + 18, y + 25, 1 - 0.18 * Math.exp((-t * t) / 25)),
        filter: "drop-shadow(0 4px 5px #0003)",
      }}
    >
      <svg width="54" height="66" viewBox="0 0 54 66">
        <path
          d="M5 4L48 38L28 39L16 57Z"
          stroke="white"
          strokeWidth="4"
          strokeLinejoin="round"
        />
      </svg>
      <div
        style={{
          ...pos(6, 6, ramp(t, 0, 23)),
          width: 116,
          height: 116,
          borderRadius: "50%",
          border: "3px solid #171719",
          opacity: 1 - ramp(t, 0, 23),
        }}
      />
    </div>
  );
}
function ProductInterface({
  name,
  children,
}: {
  name: string;
  children?: ReactNode;
}) {
  return (
    <div
      style={{
        ...pos(960, 645),
        width: 1440,
        height: 900,
        borderRadius: 28,
        overflow: "hidden",
        boxShadow: shadow,
        background: "white",
        outline: "1px solid #17171913",
      }}
    >
      <img src={staticFile(name + ".png")} width={1440} />
      {children}
    </div>
  );
}
function Transition({ t }: { t: number }) {
  return (
    <AbsoluteFill
      style={{
        background: ink,
        clipPath: "circle(" + 100 * (1 - ease(t, 0, 32)) + "% at center)",
      }}
    />
  );
}
function Capture() {
  const t = useCurrentFrame(),
    z = ease(t, 35, 129),
    e = ease(t, 368, 420),
    p = ease(t, 12, 80),
    r = pop(t, 80);
  return (
    <>
      <Background />
      <Camera
        scale={0.91 + 0.57 * z + 0.00028 * t + e * 0.6}
        x={-192 * z}
        y={80 + 120 * z + e * 32}
      >
        <ProductInterface name="capture">
          {t >= 80 && (
            <div
              style={{
                ...pos(842, 345),
                background: "white",
                width: 755,
                height: 290,
                textAlign: "center",
                opacity: r,
              }}
            >
              <div style={{ ...row, gap: 9, fontSize: 20, fontWeight: 600 }}>
                <Mic size={20} />
                <span style={{ opacity: 0.6 + 0.4 * Math.sin(t * 0.19) }}>
                  ●
                </span>{" "}
                recording · 00:0{Math.floor((t - 80) / 60)}
              </div>
              <div style={{ ...pos(377, 100, r) }}>
                <Waveform t={t} width={600} amp={62} />
              </div>
              <div style={{ ...row, gap: 14, marginTop: 160 }}>
                {["Pause", "Stop & save"].map((v, i) => (
                  <div
                    key={v}
                    style={{
                      borderRadius: 10,
                      padding: "12px 21px",
                      border: "1px solid #ddd",
                      background: i ? ink : "white",
                      color: i ? "white" : ink,
                    }}
                  >
                    {v}
                  </div>
                ))}
              </div>
            </div>
          )}
          <div style={{ opacity: 1 - ramp(t, 113, 160) }}>
            <Cursor
              x={1200 - 358 * p + 120 * ease(t, 90, 155)}
              y={570 - 301 * p + 90 * ease(t, 90, 155)}
              t={t - 80}
            />
          </div>
        </ProductInterface>
      </Camera>
      <div style={{ opacity: 1 - e }}>
        <Typography
          copy="Capture every thought."
          y={122}
          size={84}
          delay={19}
        />
      </div>
      <AbsoluteFill style={{ background: "white", opacity: e }} />
      <div style={{ ...pos(960, 540), opacity: e }}>
        <Waveform t={t} width={1050} />
      </div>
      <Transition t={t} />
    </>
  );
}
const lines = [
  "I need to finish the landing page tomorrow.",
  "What if we add offline support?",
  "We've decided to launch next week.",
];
const starts = [
  0, 10, 25, 36, 54, 65, 84, 101, 127, 141, 151, 161, 179, 198, 223, 238, 262,
  273, 290, 305,
];
function Transcript({ organize = false }: { organize?: boolean }) {
  const f = useCurrentFrame(),
    t = organize ? 420 : f,
    p = ease(t, 0, 65),
    q = ease(t, 325, 420),
    lift = organize ? ease(f, 0, 65) : 0;
  let k = 0;
  return (
    <>
      <Background />
      <div style={{ opacity: p * (1 - q) }}>
        <Camera scale={1.85 - 0.2 * p + 0.15 * q} x={-203} y={-130}>
          <ProductInterface name="detail">
            <div
              style={{
                position: "absolute",
                left: 455,
                top: 399,
                width: 770,
                height: 172,
                background: "white",
              }}
            />
          </ProductInterface>
        </Camera>
      </div>
      <div
        style={{
          ...pos(960, 642 - 90 * q - 170 * lift),
          width: 1270,
          height: 290,
          borderRadius: 24,
          background: "white",
          boxShadow: q ? shadow : "none",
          padding: "38px 58px",
          boxSizing: "border-box",
          opacity: p,
        }}
      >
        {lines.map((s, i) => (
          <div
            key={i}
            style={{
              ...type(46),
              letterSpacing: "-.04em",
              fontWeight: 490,
              lineHeight: "71px",
              opacity: organize ? 1 - ease(f, 129 + i * 64, 165 + i * 64) : 1,
            }}
          >
            {s.split(" ").map((w) => {
              const u = pop(t, 50 + starts[k++]);
              return (
                <span
                  key={k}
                  style={{
                    display: "inline-block",
                    opacity: u,
                    transform: "translateY(" + 28 * (1 - u) + "px)",
                    marginRight: 11,
                  }}
                >
                  {w}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      {!organize && (
        <>
          <AbsoluteFill style={{ opacity: 1 - p, background: "white" }} />
          <div style={{ ...pos(960, 540, 1 - p), opacity: 1 - p }}>
            <Waveform t={420 + t} width={1050} />
          </div>
          <div style={{ opacity: q }}>
            <Typography copy="From voice to words." y={212} delay={341} />
          </div>
        </>
      )}
    </>
  );
}
export function Film() {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill
      style={{
        fontFamily: "Geist",
        color: ink,
        background: "white",
        overflow: "hidden",
      }}
    >
      <style>
        {"@font-face{font-family:Geist;src:url(" +
          staticFile("Geist-Variable.woff2") +
          ");font-weight:100 900}"}
      </style>
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={300}>
          <Problem />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence durationInFrames={300}>
          <Intro />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence durationInFrames={420}>
          <Capture />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence durationInFrames={420}>
          <Transcript />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence durationInFrames={600}>
          <TaskCards />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence durationInFrames={540}>
          <Showcase />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence durationInFrames={360}>
          <Privacy />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence durationInFrames={360}>
          <CTA />
        </TransitionSeries.Sequence>
      </TransitionSeries>
      <Sequence
        name="Original score and sound design"
        durationInFrames={55 * fps}
      >
        <Html5Audio src={staticFile("score.wav")} />
      </Sequence>
    </AbsoluteFill>
  );
}

function TaskCards() {
  const t = useCurrentFrame(),
    out = ease(t, 529, 600);
  return (
    <>
      <div style={{ opacity: 1 - ease(t, 255, 286) }}>
        <Transcript organize />
      </div>
      <div style={{ opacity: 1 - ease(t, 0, 35) }}>
        <Typography copy="From voice to words." y={212} delay={-100} />
      </div>
      <div style={{ opacity: 1 - out }}>
        <Camera
          y={-70 * ease(t, 346, 419)}
          scale={1 + 0.045 * ease(t, 390, 540)}
        >
          <Typography copy="From words to clarity." y={205} delay={323} />
          {["Task", "Idea", "Decision"].map((label, i) => {
            const start = 129 + i * 64,
              p = ease(t, start, start + 46),
              h = ease(t, start - 48, start - 20),
              q = ease(t, 369 + i * 4, 410 + i * 4),
              v = ease(t, 302 + i * 6, 364 + i * 6),
              m = ease(t, 315, 374),
              l = ease(t, 414, 457),
              Icon = [Check, Lightbulb, Flag][i];
            const w = [666, 421, 385][i],
              left = [569, 652, 725][i],
              x =
                (left + w / 2) * (1 - p) +
                p * ((1 - q) * (456 + i * 504) + 960 * q),
              y =
                (310 + 71 * i) * (1 - p) +
                p * ((1 - v) * 780 + v * (465 + 165 * i));
            return (
              <div
                key={label}
                style={{
                  ...pos(x, y, 1, Math.sin(p * Math.PI) * (i - 1) * 7),
                  ...row,
                  width: w * (1 - p) + p * (460 + 660 * l),
                  height: 64 + p * (176 - 100 * m),
                  mixBlendMode: t <= start ? "multiply" : "normal",
                  background: t <= start ? "rgba(23,23,25,0.15)" : p > 0.45 ? "white" : ink,
                  color: p > 0.45 ? ink : "white",
                  borderRadius: 10 + 22 * p,
                  boxShadow: p > 0.45 ? shadow : "none",
                  clipPath:
                    t < start
                      ? "inset(0 " + 100 * (1 - h) + "% 0 0 round 10px)"
                      : undefined,
                }}
              >
                {p < 0.45 ? (
                  <span
                    style={{
                      ...type(46),
                      fontWeight: 490,
                      letterSpacing: "-.04em",
                      opacity: t <= start ? 0 : 1 - ramp(p, 0, 0.36),
                    }}
                  >
                    {
                      [
                        "finish the landing page tomorrow.",
                        "add offline support?",
                        "launch next week.",
                      ][i]
                    }
                  </span>
                ) : (
                  <>
                    <div
                      style={{
                        ...pos(
                          230 - 85 * l,
                          65 - 24 * m + 29 * l,
                          1 - 0.32 * m + 0.32 * l,
                        ),
                        ...row,
                        gap: 13,
                        width: 202,
                        fontSize: 28,
                        fontWeight: 560,
                        opacity: ramp(p, 0.45, 0.8),
                      }}
                    >
                      <div
                        style={{
                          ...row,
                          background: ink,
                          color: "white",
                          width: 52,
                          height: 52,
                          borderRadius: 16,
                        }}
                      >
                        <Icon size={28} />
                      </div>
                      {label}
                    </div>
                    <div
                      style={{
                        ...pos(230 + 420 * l, 154 - 64 * m - 20 * l),
                        fontSize: 32 - 8 * m + 17 * l,
                        width: 440 + 390 * l,
                        textAlign: "center",
                        letterSpacing: "-.04em",
                        fontWeight: 520,
                        opacity: ramp(p, 0.45, 0.85),
                      }}
                    >
                      {
                        [
                          "Finish the landing page tomorrow.",
                          "Add offline support.",
                          "Launch next week.",
                        ][i]
                      }
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </Camera>
      </div>
      <div
        style={{
          ...pos(960, 540),
          background: ink,
          width: 2300 * out,
          height: 2300 * out,
          borderRadius: "50%",
        }}
      />
    </>
  );
}
function Showcase() {
  const t = useCurrentFrame(),
    names = ["Timeline", "Projects", "To-dos", "Calendar", "Search", "Weekly"],
    ys = [160, 331, 288, 203, 375, 417];
  const i = Math.min(5, Math.max(0, Math.floor((t - 64) / 80))),
    d = t - 64 - i * 80,
    m = ease(d, 47, 76),
    e = ease(t, 465, 540);
  const z =
    0.89 + 0.23 * ease(t, 0, 84) + 0.045 * Math.sin((t * Math.PI) / 160);
  return (
    <>
      <Background dark />
      <div style={{ color: "white", opacity: 1 - e }}>
        <Typography copy="Everything in its place." y={110} size={85} />
      </div>
      <Camera
        scale={z * (0.83 + 0.17 * pop(t)) * (1 - 0.64 * e)}
        y={145 + 450 * (1 - pop(t)) - 155 * e}
        x={97 * ease(t, 0, 86) * (1 - e)}
      >
        <div style={{ opacity: 1 - e }}>
          <ProductInterface name="capture">
            {names.map((n, j) => (
              <img
                key={n}
                width={1440}
                height={900}
                src={staticFile(n + ".png")}
                style={{
                  position: "absolute",
                  inset: 0,
                  display: j === i && d >= 0 ? "block" : "none",
                  clipPath: "inset(0 0 " + 100 * (1 - ease(d, 0, 10)) + "% 0)",
                }}
              />
            ))}
            {d >= 0 && d < 16 && (
              <img
                width={1440}
                src={staticFile((names[i - 1] || "capture") + ".png")}
                style={{
                  position: "absolute",
                  inset: 0,
                  clipPath: "inset(" + 100 * ease(d, 0, 10) + "% 0 0 0)",
                }}
              />
            )}
            <Cursor
              x={164 + 360 * (1 - ease(t, 0, 64)) + 22 * Math.sin(t * 0.08)}
              y={
                ys[i] +
                (ys[Math.min(5, i + 1)] - ys[i]) * m +
                221 * (1 - ease(t, 0, 64))
              }
              t={d}
            />
          </ProductInterface>
        </div>
      </Camera>
      <div
        style={{
          ...pos(960, 540),
          width: 1440 * z * (1 - 0.64 * e),
          height: 900 * z * (1 - 0.64 * e),
          border: "7px solid white",
          borderRadius: 30,
          opacity: e,
        }}
      />
    </>
  );
}
function Privacy() {
  const t = useCurrentFrame(),
    out = ease(t, 295, 360),
    p = ease(t, 0, 49);
  return (
    <>
      <Background dark />
      <div style={{ color: "white" }}>
        <div
          style={{
            ...pos(960, 540 - 161 * p + 161 * out, (1 - 0.17 * p) * (1 - out)),
            width: 471,
            height: 295,
            border: "7px solid white",
            borderRadius: 30,
            ...row,
          }}
        >
          <div
            style={{
              ...pos(235, 323, p),
              width: 580,
              height: 14,
              borderRadius: 20,
              background: "white",
            }}
          />
          {[HardDrive, ShieldCheck].map((Icon, i) => (
            <div
              key={i}
              style={{
                ...pos(
                  235,
                  147,
                  i ? pop(t, 118) : pop(t, 17) * (1 - ease(t, 101, 125)),
                ),
              }}
            >
              <Icon size={156} strokeWidth={1.4} />
            </div>
          ))}
          {range(8).map((i) => {
            const a = (i * Math.PI) / 4 + t * 0.009;
            const r = pop(t, 46 + i * 4) * (1 - ease(t, 193 + i * 4, 266));
            return (
              <div
                key={i}
                style={{
                  ...pos(
                    235 + 529 * Math.cos(a) * r,
                    147 + 290 * Math.sin(a) * r,
                    r,
                  ),
                  width: 13,
                  height: 13,
                  borderRadius: 50,
                  background: "white",
                }}
              />
            );
          })}
        </div>
        {[
          "Local-first.",
          "No account required.",
          "Your thoughts stay yours.",
        ].map((copy, i) => (
          <div
            key={copy}
            style={{
              opacity: 1 - ease(t, [89, 184, 296][i], [109, 204, 335][i]),
            }}
          >
            <Typography
              copy={copy}
              y={745}
              size={i === 2 ? 106 : 115}
              delay={[8, 103, 198][i]}
            />
          </div>
        ))}
      </div>
      <div
        style={{
          ...pos(960, 540),
          background: "white",
          width: 2280 * out,
          height: 2280 * out,
          borderRadius: "50%",
        }}
      />
    </>
  );
}
function CTA() {
  const t = useCurrentFrame(),
    p = ease(t, 0, 68),
    q = ease(t, 88, 140);
  return (
    <>
      <Background />
      {[
        Mic,
        Check,
        FileText,
        Calendar,
        Lightbulb,
        ShieldCheck,
        Flag,
        Folder,
      ].map((Icon, i) => {
        const a = (i * Math.PI) / 4 + p * 1.3;
        return (
          <div
            key={i}
            style={{
              ...pos(
                960 + 930 * Math.cos(a) * (1 - p),
                540 + 510 * Math.sin(a) * (1 - p),
                pop(t, i * 2) * (1 - p),
                -20 * (1 - p),
              ),
              ...row,
              width: 125,
              height: 125,
              background: "white",
              borderRadius: 36,
              boxShadow: shadow,
            }}
          >
            <Icon size={57} />
          </div>
        );
      })}
      <Camera scale={1 + 0.035 * ease(t, 94, 354)}>
        <LogoReveal t={t - 45} y={540 - 199 * q} size={193} />
        <Typography copy="Speakwell" y={548} delay={103} size={147} />
        <div style={{ color: muted }}>
          <Typography
            copy="Speak freely. Stay organized."
            y={693}
            delay={144}
            size={60}
          />
        </div>
        <div style={{ ...pos(960, 845, pop(t, 209)) }}>
          <Interactive.Div
            style={{
              ...type(32),
              letterSpacing: "-.026em",
              padding: "21px 42px",
              background: ink,
              color: "white",
              borderRadius: 60,
            }}
          >
            speakwelll.vercel.app
          </Interactive.Div>
        </div>
      </Camera>
    </>
  );
}


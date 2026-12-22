import Link from "next/link";
import { StarButton } from "@/components/star-button";
import {
  ArrowUpRight,
  ArrowRight,
  Mic,
  AudioLines,
  LockKeyhole,
  CheckCircle2,
  Lightbulb,
  CornerDownRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
function Wave() {
  return (
    <div className="wave" aria-hidden>
      {Array.from({ length: 185 }, (_, i) => {
        const x = i / 184,
          h =
            Math.sin(x * Math.PI) ** 0.7 *
            (0.18 + 0.82 * Math.sin(12 * x + 0.3) ** 4) *
            (0.27 + 0.73 * Math.cos(i * 31.7 + i * i) ** 2);
        return (
          <i
            key={i}
            style={{
              height: 4 + 145 * h,
              opacity: Math.min(1, 0.15 + 4 * x, 0.15 + 4 * (1 - x)),
            }}
          />
        );
      })}
    </div>
  );
}
export default function Home() {
  return (
    <div className="landing">
      <nav>
        <strong>
          <AudioLines />
          Speakwell
        </strong>
        <a href="#how">How it works</a>
        <a href="#privacy">Privacy</a>
        <a href="#faq">FAQ</a>
        <div className="flex items-center gap-2">
          <StarButton />
          <Button asChild>
            <Link prefetch={false} href="/app">
              Open app <ArrowUpRight />
            </Link>
          </Button>
        </div>
      </nav>
      <div className="hero">
        <h1>
          Your thoughts,
          <br />
          beautifully organized.
        </h1>
        <p>
          Speak your mind. Speakwell turns your voice into organized notes,
          tasks, ideas and decisions — privately, right on your device.
        </p>
        <Button asChild>
          <Link prefetch={false} href="/app">
            Start capturing <ArrowRight />
          </Link>
        </Button>
      </div>
      <figure>
        <div className="row">
          <strong>
            <AudioLines /> Speakwell
          </strong>
          <small>Illustrative preview</small>
        </div>
        <div className="sound">
          <Wave />
          <Link prefetch={false} href="/app" aria-label="Open recorder">
            <Mic />
          </Link>
        </div>
        <div className="example">
          <p>
            “I need to send the draft tomorrow. What if we add a short
            introduction?”
          </p>
          <div>
            <span>
              <CheckCircle2 />
              Send the draft tomorrow
            </span>
            <span>
              <Lightbulb />
              Add a short introduction
            </span>
          </div>
        </div>
      </figure>
      <article id="how">
        <h2>Speak freely. Stay organized.</h2>
        {[
          [
            "Capture a thought",
            "Record with your microphone, upload an audio file or paste a transcript. Keep the original alongside your edits.",
          ],
          [
            "Turn speech into text",
            "Whisper transcribes on your device. Listen back, correct a word and run analysis again.",
          ],
          [
            "Find the next step",
            "English phrase rules pick out tasks, ideas, decisions and questions. Project keywords group related notes.",
          ],
        ].map(([title, p]) => (
          <section key={title}>
            <h3>
              <CornerDownRight />
              {title}
            </h3>
            <p>{p}</p>
          </section>
        ))}
        <h2 id="privacy">
          <LockKeyhole /> Yours by default
        </h2>
        <p>
          Your notebook lives in this browser. Local transcription downloads
          model files and keeps audio here. Optional live recognition may send
          speech to your browser provider. Stored notes are unencrypted.
        </p>
        <h2>Working offline</h2>
        <p>
          Open the app online first and download Whisper in Settings. After
          caching finishes, supported browsers can record, search and organize
          offline. Live speech may require internet access.
        </p>
        <h2 id="faq">Frequently asked questions</h2>
        {[
          [
            "Do I need an account?",
            "No. Open the notebook and start capturing.",
          ],
          [
            "Can I move my notes?",
            "Use Full backup in Settings to transfer recordings and notes. Clearing browser storage can erase your notebook.",
          ],
          [
            "Is transcription always accurate?",
            "No. Review transcripts and extracted items before relying on them. You can edit both.",
          ],
        ].map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
        <footer>Speakwell · Speak freely. Stay organized.</footer>
      </article>
    </div>
  );
}

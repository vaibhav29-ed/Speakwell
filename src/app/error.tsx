"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main>
      <article role="alert">
        <h1>Notebook unavailable</h1>
        <p>
          Check that this browser allows site storage. Keep your browser data
          intact and try again.
        </p>
        <button className="primary" onClick={reset}>
          Try again
        </button>
      </article>
    </main>
  );
}

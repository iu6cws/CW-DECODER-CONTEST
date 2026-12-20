import { useEffect, useState } from "react";

const formatUtc = (date: Date) =>
  `${date.getUTCHours().toString().padStart(2, "0")}:${date
    .getUTCMinutes()
    .toString()
    .padStart(2, "0")}`;

// Operators log in UTC, so keep it in view next to the copy.
export function UtcClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <time className="utc" dateTime={now.toISOString()}>
      {formatUtc(now)} UTC
    </time>
  );
}

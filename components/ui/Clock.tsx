"use client";

import { useEffect, useState } from "react";

/** The time in a city, to the minute. Renders a placeholder until the browser takes over. */
export function Clock({ timeZone }: { timeZone: string }) {
  const [time, setTime] = useState<string | null>(null);

  useEffect(() => {
    const format = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false });
    let timer = 0;
    const tick = () => {
      setTime(format.format(new Date()));
      timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50); // on the minute
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [timeZone]);

  return <span className="city__time">{time ?? "--:--"}</span>;
}

export function City({ name, timeZone, lat, lng }: { name: string; timeZone: string; lat: string; lng: string }) {
  return (
    <div className="city">
      <Clock timeZone={timeZone} />
      <span className="city__name">{name}</span>
      <span className="city__at">
        {lat}, {lng}
      </span>
    </div>
  );
}

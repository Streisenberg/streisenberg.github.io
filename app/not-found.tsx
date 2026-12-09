import { TLink } from "@/components/shell/TLink";

export default function NotFound() {
  return (
    <div className="scene" data-scene="dust" data-tint="#8f85ff">
      <div className="wrap" style={{ minHeight: "100svh", display: "grid", alignContent: "center", justifyItems: "start", gap: "1.5rem" }}>
        <h1 className="display">This page isn’t here.</h1>
        <p className="lede" style={{ color: "var(--mist)", maxWidth: "30rem" }}>
          The address may have changed, or the link was mistyped. The story starts on the home page.
        </p>
        <TLink href="/" className="btn btn--solid">
          Go to the home page
        </TLink>
      </div>
    </div>
  );
}

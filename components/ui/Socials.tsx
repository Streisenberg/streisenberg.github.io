import { socials, type SocialId } from "@/content/site";
import { SocialIcon } from "./Icons";

export function Socials({ only }: { only?: SocialId[] }) {
  const list = only ? socials.filter((s) => only.includes(s.id)) : socials;
  return (
    <ul className="socials">
      {list.map((s) => (
        <li key={s.id}>
          <a className="social" href={s.href} {...(s.id === "email" ? {} : { target: "_blank", rel: "noreferrer" })}>
            <SocialIcon id={s.id} />
            {s.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

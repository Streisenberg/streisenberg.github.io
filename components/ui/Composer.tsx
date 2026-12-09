"use client";

import { useState, type FormEvent } from "react";
import { site } from "@/content/site";
import { MailIcon } from "./Icons";

/**
 * Writes an email rather than sending one: this site has no server, so the
 * form hands the finished message to the visitor's own mail app.
 */
export function Composer() {
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const body = name.trim() ? `${message.trim()}\n\n${name.trim()}` : message.trim();
    window.location.href = `mailto:${site.email}?subject=${encodeURIComponent(subject.trim())}&body=${encodeURIComponent(body)}`;
  };

  return (
    <form className="composer" onSubmit={submit}>
      <div className="field">
        <label htmlFor="c-name">Your name</label>
        <input id="c-name" name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="c-subject">Subject</label>
        <input id="c-subject" name="subject" required value={subject} onChange={(e) => setSubject(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="c-message">Message</label>
        <textarea id="c-message" name="message" required value={message} onChange={(e) => setMessage(e.target.value)} />
      </div>
      <button type="submit" className="btn btn--solid" style={{ justifySelf: "start" }}>
        <MailIcon />
        Open in your email app
      </button>
      <p className="composer__note">
        This opens your email app with the message ready to send to {site.email}. Nothing is sent from this page.
      </p>
    </form>
  );
}

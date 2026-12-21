import type { ComponentProps } from "react";

export function Button({
  busy,
  disabled,
  type = "button",
  ...props
}: ComponentProps<"button"> & { busy?: boolean }) {
  return <button type={type} disabled={busy || disabled} aria-busy={busy} {...props} />;
}

export function Input(props: ComponentProps<"input">) {
  return (
    <input {...props} aria-invalid={props["aria-invalid"] ?? Boolean(props["aria-errormessage"])} />
  );
}

export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={"glass-card " + className} {...props} />;
}

export function Navbar({ className = "", ...props }: ComponentProps<"header">) {
  return <header className={"navbar " + className} {...props} />;
}

export function Modal({ className = "", ...props }: ComponentProps<"dialog">) {
  return <dialog className={"glass-card " + className} {...props} />;
}

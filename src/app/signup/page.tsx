import { redirect } from "next/navigation";

/** Account creation is intentionally disabled: Mio is an internal, private workspace. */
export default function SignupPage() {
  redirect("/mio");
}

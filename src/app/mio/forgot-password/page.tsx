import { redirect } from "next/navigation";

/** Password recovery is not part of Mio internal access model. */
export default function MioForgotPasswordPage() {
  redirect("/mio");
}

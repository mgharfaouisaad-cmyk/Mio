import { redirect } from "next/navigation";

/** The old Benchmark dashboard remains in the archive routes; Mio is the product entry point. */
export default function DashboardEntry() {
  redirect("/mio");
}

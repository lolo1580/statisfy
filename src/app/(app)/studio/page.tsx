import { redirect } from "next/navigation";

/** Ancienne URL : le Studio est désormais dans les réglages. */
export default function StudioRedirectPage() {
  redirect("/settings/studio");
}

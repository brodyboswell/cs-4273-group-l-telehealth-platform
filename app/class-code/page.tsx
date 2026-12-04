import { redirect } from "next/navigation";

// Students now add classes from the Courses page; keep old links working.
export default function ClassCodePage() {
  redirect("/courses");
}

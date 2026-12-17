import { FacultyWorkspace } from "../faculty-workspace";
import { FacultySettingsClient } from "@/features/faculty-access/faculty-settings-client";
import { listFacultyAccounts } from "@/lib/server/faculty-auth";
import { facultyPageSession } from "@/lib/server/faculty-page";

export const dynamic = "force-dynamic";

export default async function FacultySettingsPage() {
  const { token, session } = await facultyPageSession();
  const accounts = await listFacultyAccounts(token);

  return (
    <FacultyWorkspace title="Settings" section="settings">
      <FacultySettingsClient currentFaculty={session.faculty} accounts={accounts} />
    </FacultyWorkspace>
  );
}

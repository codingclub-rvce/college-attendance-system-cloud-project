import type { Metadata } from "next";
import Link from "next/link";
import { WebsiteShell } from "../website-shell";
import { CollegeMark } from "@/features/brand/brand";
import { ThemeToggle } from "@/features/faculty-ui/theme-toggle";
import { CloudMappingView } from "@/features/cloud-mapping/cloud-mapping-view";
import { getLiveCloudTelemetry } from "@/features/cloud-mapping/telemetry.server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cloud Computing Course Map (IS355TBD) · RVCE Attendance",
  description:
    "Maps RVCE Cloud Computing syllabus units I–V to the architecture, security boundaries, containers, and live telemetry of the College Attendance System.",
};

export default async function PublicCloudMappingPage() {
  const telemetry = await getLiveCloudTelemetry();

  return (
    <WebsiteShell>
      <main className="website-shell website-admin">
        <header className="website-header website-admin-header">
          <div className="website-admin-heading">
            <CollegeMark size="sm" />
            <p className="sx-eyebrow">RVCE · IS355TBD Cloud Computing Map</p>
          </div>
          <nav className="website-admin-nav" aria-label="Public navigation">
            <div className="tabs">
              <Link className="tab" href="/">
                <span className="tab-label">Home</span>
              </Link>
              <Link className="tab" href="/verify">
                <span className="tab-label">Student Check</span>
              </Link>
              <Link className="tab" href="/cloud" aria-current="page" data-shown="true">
                <span className="tab-highlight" aria-hidden />
                <span className="tab-label">Cloud Map</span>
              </Link>
            </div>
          </nav>
          <div className="website-admin-actions">
            <ThemeToggle />
            <Link className="btn btn-primary" href="/faculty/login">
              Faculty sign-in
            </Link>
          </div>
        </header>

        <div className="website-admin-content">
          <h1 className="website-admin-title sr-only">Cloud Computing Syllabus Mapping</h1>
          <CloudMappingView initialTelemetry={telemetry} />
        </div>
      </main>
    </WebsiteShell>
  );
}

import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/ui";
import { DashboardPage } from "./pages/DashboardPage";
import { OrgListPage } from "./pages/OrgListPage";
import { OrgDetailPage } from "./pages/OrgDetailPage";
import { DuplicatesPage } from "./pages/DuplicatesPage";
import { ImportsPage } from "./pages/ImportsPage";
import {
  AutomationPage,
  CrmPage,
  RoadmapPage,
  SourcesPage,
} from "./pages/OpsPages";
import { AgentPage } from "./pages/AgentPage";

export default function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/agent" element={<AgentPage />} />
          <Route
            path="/planners"
            element={<OrgListPage type="EVENT_PLANNER" />}
          />
          <Route path="/venues" element={<OrgListPage type="VENUE" />} />
          <Route path="/organizations/:id" element={<OrgDetailPage />} />
          <Route path="/duplicates" element={<DuplicatesPage />} />
          <Route path="/imports" element={<ImportsPage />} />
          <Route path="/automation" element={<AutomationPage />} />
          <Route path="/crm" element={<CrmPage />} />
          <Route path="/sources" element={<SourcesPage />} />
          <Route path="/roadmap" element={<RoadmapPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}

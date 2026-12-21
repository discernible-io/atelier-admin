import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { AdminShell } from "./components/layout/AdminShell";
import { RequireAuth } from "./components/layout/RequireAuth";
import { LoginPage } from "./pages/LoginPage";
import { DocumentsPage } from "./pages/DocumentsPage";
import { DocumentPage } from "./pages/DocumentPage";
import { DocumentHistoryPage } from "./pages/DocumentHistoryPage";
import { FeedPage } from "./pages/FeedPage";
import { WatchesPage } from "./pages/WatchesPage";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<RequireAuth />}>
            <Route element={<AdminShell />}>
              <Route index element={<DocumentsPage />} />
              <Route path="graveyard" element={<DocumentsPage view="graveyard" />} />
              <Route path="directory" element={<DocumentsPage view="directory" />} />
              <Route path="tasks" element={<DocumentsPage view="tasks" />} />
              <Route path="backlog" element={<DocumentsPage view="backlog" />} />
              <Route path="teams" element={<DocumentsPage view="teams" />} />
              <Route path="feed" element={<FeedPage />} />
              <Route path="watches" element={<WatchesPage />} />
              <Route path="docs/:id" element={<DocumentPage />} />
              <Route path="docs/:id/history" element={<DocumentHistoryPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

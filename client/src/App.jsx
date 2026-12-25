import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import AppLayout from "./components/AppLayout.jsx";

const DashboardPage = lazy(() => import("./pages/DashboardPage.jsx"));
const HistoryPage = lazy(() => import("./pages/HistoryPage.jsx"));
const InterviewRoomPage = lazy(() => import("./pages/InterviewRoomPage.jsx"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage.jsx"));
const ReportPage = lazy(() => import("./pages/ReportPage.jsx"));
const SettingsPage = lazy(() => import("./pages/SettingsPage.jsx"));
const SetupPage = lazy(() => import("./pages/SetupPage.jsx"));

function PageLoading() {
  return (
    <div className="page-loading" role="status">
      <span className="loading-indicator" />
      Loading page…
    </div>
  );
}

function LazyPage({ children }) {
  return <Suspense fallback={<PageLoading />}>{children}</Suspense>;
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<LazyPage><DashboardPage /></LazyPage>} />
        <Route path="setup" element={<LazyPage><SetupPage /></LazyPage>} />
        <Route path="history" element={<LazyPage><HistoryPage /></LazyPage>} />
        <Route path="settings" element={<LazyPage><SettingsPage /></LazyPage>} />
        <Route path="interview/:id" element={<LazyPage><InterviewRoomPage /></LazyPage>} />
        <Route path="report/:id" element={<LazyPage><ReportPage /></LazyPage>} />
        <Route path="*" element={<LazyPage><NotFoundPage /></LazyPage>} />
      </Route>
    </Routes>
  );
}

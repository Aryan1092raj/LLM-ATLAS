import React, { lazy, Suspense, useEffect, useMemo, useRef } from "react";
import { BrowserRouter, Routes, Route, Link, useLocation, useNavigationType } from "react-router-dom";
import "./index.css";
import "./styles/animations.css";
import "./App.css";

import { useLiveData } from "./hooks/useLiveData";
import { buildCatalog } from "./lib/catalog";
import { describePage } from "./lib/seo";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import LoadingScreen from "./components/LoadingScreen";
import HomePage from "./pages/HomePage";
import CompanyPage from "./pages/CompanyPage";
import ModelDetailPage from "./pages/ModelDetailPage";
import ComparePage from "./pages/ComparePage";
import MethodologyPage from "./pages/MethodologyPage";
import FamiliesPage from "./pages/FamiliesPage";
import FamilyExplainerPage from "./pages/FamilyExplainerPage";
import TimelinePage from "./pages/TimelinePage";
import ChangelogPage from "./pages/ChangelogPage";
import CalculatorPage from "./pages/CalculatorPage";
import FinderPage from "./pages/FinderPage";
import NotFoundPage from "./pages/NotFoundPage";
import { DataContext } from "./context/DataContext";

const ExplorePage = lazy(() => import("./pages/ExplorePage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));

function Shell() {
  const { data, error, loading } = useLiveData();
  const navigationType = useNavigationType();
  const location = useLocation();

  const ctxValue = useMemo(() => {
    if (!data) return { data: null, companies: [], allModels: [], findModel: () => null };
    return buildCatalog(data);
  }, [data]);

  const navItems = [
    { id: "home", label: "Home", to: "/" },
    { id: "compare", label: "Compare", to: "/compare" },
    { id: "calculator", label: "Calculator", to: "/calculator" },
    { id: "explore", label: "3D Map", to: "/explore" },
    { id: "families", label: "Families", to: "/families" },
    { id: "timeline", label: "Timeline", to: "/timeline" },
    { id: "methodology", label: "Methodology", to: "/methodology" }
  ];

  const activeId = (() => {
    const p = location.pathname;
    if (p.startsWith("/compare")) return "compare";
    if (p.startsWith("/calculator")) return "calculator";
    if (p.startsWith("/explore")) return "explore";
    if (p.startsWith("/families") || p.startsWith("/family/")) return "families";
    if (p.startsWith("/timeline")) return "timeline";
    if (p.startsWith("/methodology")) return "methodology";
    if (p.startsWith("/changelog")) return "changelog";
    if (p === "/" || p === "") return "home";
    return "";
  })();

  // Back and forward keep the browser's own scroll position.
  const lastPath = useRef(location.pathname);
  useEffect(() => {
    if (lastPath.current === location.pathname) return;
    lastPath.current = location.pathname;
    if (navigationType !== "POP") window.scrollTo(0, 0);
  }, [location.pathname, navigationType]);

  useEffect(() => {
    if (data) document.title = describePage(location.pathname, ctxValue).title;
  }, [location.pathname, data, ctxValue]);

  if (error) {
    return (
      <div className="container section">
        <div className="clay clay--lg fx-pop" style={{ padding: 32, textAlign: "center" }}>
          <h2>Couldn't load data</h2>
          <p style={{ color: "var(--clay-ink-soft)" }}>{error}</p>
          <button className="btn btn--peach" onClick={() => window.location.reload()}>Retry</button>
        </div>
      </div>
    );
  }

  return (
    <DataContext.Provider value={ctxValue}>
      <Navbar
        items={navItems}
        activeId={activeId}
        cta={
          <Link to="/finder" className="btn btn--accent">Find a model</Link>
        }
      />
      <main id="main" className="container" tabIndex={-1} aria-busy={loading}>
        {loading ? <LoadingScreen /> : <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/company/:companyKey" element={<CompanyPage />} />
          <Route path="/model/*" element={<ModelDetailPage />} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/compare/:pair" element={<ComparePage />} />
          <Route path="/finder" element={<FinderPage />} />
          <Route path="/calculator" element={<CalculatorPage />} />
          <Route path="/explore" element={<Suspense fallback={null}><ExplorePage /></Suspense>} />
          <Route path="/admin" element={<Suspense fallback={null}><AdminPage /></Suspense>} />
          <Route path="/families" element={<FamiliesPage />} />
          <Route path="/family/:familyId" element={<FamilyExplainerPage />} />
          <Route path="/timeline" element={<TimelinePage />} />
          <Route path="/methodology" element={<MethodologyPage />} />
          <Route path="/changelog" element={<ChangelogPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>}
      </main>
      {!loading && <Footer />}
    </DataContext.Provider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Shell />
    </BrowserRouter>
  );
}
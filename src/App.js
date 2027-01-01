import React, { lazy, Suspense, useEffect, useMemo, useRef } from "react";
import { BrowserRouter, Routes, Route, Link, useLocation, useNavigationType } from "react-router-dom";
import "./index.css";
import "./styles/animations.css";
import "./App.css";

import { useLiveData } from "./hooks/useLiveData";
import { buildCatalog } from "./lib/catalog";
import { usePageMetadata } from "./hooks/usePageMetadata";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import LoadingScreen from "./components/LoadingScreen";
import HomePage from "./pages/HomePage";
import NotFoundPage from "./pages/NotFoundPage";
import { DataContext } from "./context/DataContext";
import { ANSWER_PAGES } from "./lib/answers";

// The page being opened starts downloading at once, alongside the data.
function lazyPage(path, load) {
  if (window.location.pathname.startsWith(path)) load().catch(() => {});
  return lazy(load);
}

const CompanyPage = lazyPage("/company/", () => import("./pages/CompanyPage"));
const ModelDetailPage = lazyPage("/model/", () => import("./pages/ModelDetailPage"));
const ComparePage = lazyPage("/compare", () => import("./pages/ComparePage"));
const MethodologyPage = lazyPage("/methodology", () => import("./pages/MethodologyPage"));
const DevelopersPage = lazyPage("/developers", () => import("./pages/DevelopersPage"));
const FamiliesPage = lazyPage("/families", () => import("./pages/FamiliesPage"));
const FamilyExplainerPage = lazyPage("/family/", () => import("./pages/FamilyExplainerPage"));
const TimelinePage = lazyPage("/timeline", () => import("./pages/TimelinePage"));
const ChangelogPage = lazyPage("/changelog", () => import("./pages/ChangelogPage"));
const CalculatorPage = lazyPage("/calculator", () => import("./pages/CalculatorPage"));
const FinderPage = lazyPage("/finder", () => import("./pages/FinderPage"));
const ExplorePage = lazyPage("/explore", () => import("./pages/ExplorePage"));
const RankingsPage = lazyPage("/rankings", () => import("./pages/RankingsPage"));
const ModelsPage = lazyPage("/models", () => import("./pages/ModelsPage"));
const AnswerPage = lazy(() => import("./pages/AnswerPage"));
const AdminPage = lazyPage("/admin", () => import("./pages/AdminPage"));

function LoadError({ message }) {
  return (
    <div className="container section">
      <div className="clay clay--lg fx-pop" style={{ padding: 32, textAlign: "center" }}>
        <h2>Couldn't load data</h2>
        <p style={{ color: "var(--clay-ink-soft)" }}>{message}</p>
        <button className="btn btn--peach" onClick={() => window.location.reload()}>Retry</button>
      </div>
    </div>
  );
}

// A tab left open across a deploy asks for page files that no longer exist.
class PageErrorBoundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidUpdate(prev) {
    if (this.state.error && prev.path !== this.props.path) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return <LoadError message="This page didn't load. Retry to get the latest version." />;
  }
}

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
    { id: "rankings", label: "Rankings", to: "/rankings" },
    { id: "models", label: "Models", to: "/models" },
    { id: "compare", label: "Compare", to: "/compare" },
    { id: "calculator", label: "Calculator", to: "/calculator" },
    { id: "more", label: "More", items: [
      { id: "explore", label: "3D Map", to: "/explore" },
      { id: "families", label: "Families", to: "/families" },
      { id: "timeline", label: "Timeline", to: "/timeline" },
      { id: "methodology", label: "Methodology", to: "/methodology" },
      { id: "developers", label: "API", to: "/developers" }
    ] }
  ];

  const activeId = (() => {
    const p = location.pathname;
    if (p.startsWith("/rankings")) return "rankings";
    if (p.startsWith("/models")) return "models";
    if (p.startsWith("/compare")) return "compare";
    if (p.startsWith("/calculator")) return "calculator";
    if (p.startsWith("/explore")) return "explore";
    if (p.startsWith("/families") || p.startsWith("/family/")) return "families";
    if (p.startsWith("/timeline")) return "timeline";
    if (p.startsWith("/methodology")) return "methodology";
    if (p.startsWith("/developers")) return "developers";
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

  usePageMetadata(location.pathname, ctxValue);

  if (error) return <LoadError message={error} />;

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
        {loading ? <LoadingScreen /> : (
          <PageErrorBoundary path={location.pathname}>
            <Suspense fallback={<LoadingScreen />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/company/:companyKey" element={<CompanyPage />} />
                <Route path="/model/*" element={<ModelDetailPage />} />
                <Route path="/compare" element={<ComparePage />} />
                <Route path="/compare/:pair" element={<ComparePage />} />
                <Route path="/finder" element={<FinderPage />} />
                <Route path="/calculator" element={<CalculatorPage />} />
                <Route path="/explore" element={<ExplorePage />} />
                <Route path="/rankings" element={<RankingsPage />} />
                <Route path="/rankings/:slug" element={<RankingsPage />} />
                {Object.keys(ANSWER_PAGES).map((path) => <Route key={path} path={path} element={<AnswerPage path={path} />} />)}
                <Route path="/models" element={<ModelsPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="/families" element={<FamiliesPage />} />
                <Route path="/family/:familyId" element={<FamilyExplainerPage />} />
                <Route path="/timeline" element={<TimelinePage />} />
                <Route path="/methodology" element={<MethodologyPage />} />
                <Route path="/developers" element={<DevelopersPage />} />
                <Route path="/changelog" element={<ChangelogPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </PageErrorBoundary>
        )}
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
import Dashboard from './components/Dashboard';

export default function App() {
  return (
    <div className="app">
      <header className="app-header">
        <h1>Personal Tracker</h1>
        <p className="app-subtitle">Exercise, code, writing &amp; reading — one place, config-driven.</p>
      </header>
      <Dashboard />
    </div>
  );
}

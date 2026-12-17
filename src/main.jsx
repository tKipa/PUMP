import { Component } from 'react';
import { createRoot } from 'react-dom/client';
import LaunchGate from './routes/index.jsx';
import './styles.css';

class GameErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error(error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="flex min-h-screen items-center justify-center bg-background px-4"><div className="max-w-md text-center"><h1 className="text-xl font-semibold tracking-tight text-foreground">This page didn't load</h1><p className="mt-2 text-sm text-muted-foreground">Something went wrong on our end. You can try refreshing.</p><button className="mt-6 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground" onClick={() => window.location.reload()}>Try again</button></div></div>;
  }
}

createRoot(document.getElementById('root')).render(<GameErrorBoundary><LaunchGate /></GameErrorBoundary>);

import { NavLink, Route, Routes } from 'react-router-dom'
// guscio dell'app: header con nav + tre pagine
import Dashboard from './pages/Dashboard'
import Prenotazioni from './pages/Prenotazioni'
import Recensioni from './pages/Recensioni'

export default function App() {
  return (
    <div className="app">
      <header className="app-header">
        <span className="logo">BUBY TRAVEL</span>
        <nav aria-label="Navigazione principale">
          <NavLink to="/">Dashboard</NavLink>
          <NavLink to="/prenotazioni">Prenotazioni</NavLink>
          <NavLink to="/recensioni">Recensioni</NavLink>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/prenotazioni" element={<Prenotazioni />} />
          <Route path="/recensioni" element={<Recensioni />} />
        </Routes>
      </main>
    </div>
  )
}

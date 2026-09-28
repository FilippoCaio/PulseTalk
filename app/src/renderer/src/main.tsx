import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import Apertura from './atrio/Apertura'
import Cartellini from './Cartellini'
import Problemi from './Problemi'
import Rete from './Rete'
import { Diagnostica } from './lib/diagnostica'
import { applicaTemaSalvato } from './lib/tema'
import './index.css'

// I colori di ieri, rimessi su prima che React disegni qualcosa. Le
// impostazioni vere arrivano da un giro asincrono, e fino ad allora l'app
// sarebbe dipinta con quelli di serie: su un tema chiaro sono due decimi di
// nero a tutto schermo, a ogni apertura.
applicaTemaSalvato()

createRoot(document.getElementById('radice')!).render(
  <StrictMode>
    <Rete>
      <Diagnostica>
        <App />
        <Problemi />
      </Diagnostica>
    </Rete>
    {/* Fuori da tutto, e apposta: e' un foglio appeso sopra alla finestra, non
        un passaggio da attraversare. Sotto, l'applicazione parte subito. */}
    <Apertura />
    {/* Fuori da tutto anche lui, e per la stessa ragione: si ancora alla
        finestra, deve poter comparire sopra a qualunque pannello, e non fa
        parte di nessuna schermata in particolare. Uno solo per tutta l'app:
        ascolta i `title` di chiunque, dovunque siano. */}
    <Cartellini />
  </StrictMode>
)

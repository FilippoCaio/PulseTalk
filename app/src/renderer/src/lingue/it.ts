import type { Dizionario } from '@shared/lingue'

/**
 * Italiano.
 *
 * Nato girando `en.ts` il giorno in cui la lingua sorgente e' passata
 * all'inglese: fino a quel momento l'italiano era il sorgente e non aveva
 * bisogno di un pacchetto, perche' la chiave *era* la frase.
 *
 * Le chiavi sono le frasi inglesi per esteso, con gli stessi apostrofi
 * tipografici che stanno nel sorgente: una chiave che differisce di un
 * carattere e' una chiave che non esiste, e la frase resta inglese senza dire
 * perche'. `scripts/frasi.mjs --controlla` dice quali righe si sono
 * scollegate.
 *
 * I segnaposto fra graffe — `{quanti}`, `{canale}` — sono nomi che il codice
 * riempie: si ricopiano uguali, si possono spostare dentro alla frase, non si
 * traducono.
 */
const it: Dizionario = {
  'Connected, but Pulse Mixer is not driving PulseTalk: what you chose here applies.':
    'Collegato, ma Pulse Mixer non sta comandando PulseTalk: vale quello che hai scelto qui.',
  'Connected: Pulse Mixer is driving PulseTalk.': 'Collegato: Pulse Mixer sta comandando PulseTalk.',
  'Follow Pulse Mixer': 'Segui Pulse Mixer',
  'Pulse Mixer': 'Pulse Mixer',
  'Pulse Mixer asks for «{nome}», which PulseTalk cannot tell apart or does not see: the device chosen here applies.':
    'Pulse Mixer chiede «{nome}», che PulseTalk non vede o non sa distinguere da un altro: vale il dispositivo scelto qui.',
  'Pulse Mixer decides this.': 'Lo decide Pulse Mixer.',
  'Pulse Mixer decides what is greyed out.': 'Quello che e’ spento lo decide Pulse Mixer.',
  'Pulse Mixer is deciding some of the values on this page: they are greyed out here, and they change from there. To decide here again, turn off “Follow Pulse Mixer” at the bottom of the page.':
    'Alcuni valori di questa pagina li sta decidendo Pulse Mixer: qui sono spenti, e si cambiano di la’. Per tornare a deciderli qui, spegni «Segui Pulse Mixer» in fondo alla pagina.',
  'Pulse Mixer is keeping a single input, and the browser filter would mix the two: the strong one is used instead.':
    'Pulse Mixer tiene un ingresso solo, e il filtro del browser mescolerebbe i due: al suo posto lavora quello forte.',
  'Pulse Mixer is not running: what you chose here applies.':
    'Pulse Mixer non e’ aperto: vale quello che hai scelto qui.',
  'The app that manages every audio device on this computer.':
    'L’app che governa tutti i dispositivi audio di questo computer.',
  'While Pulse Mixer is running and has been told to drive PulseTalk, its microphone, output, volumes, filters and mute apply to calls. What you chose here stays saved, and comes back when it closes.':
    'Quando Pulse Mixer e’ aperto e gli hai detto di comandare PulseTalk, nelle chiamate valgono il suo microfono, la sua uscita, i volumi, i filtri e il muto. Quello che hai scelto qui resta salvato, e torna quando si chiude.',
  ' and ': ' e ',
  '— from the call microphone, without reopening it':
    '— dal microfono della chiamata, senza riaprirlo',
  ', or a row of colours copied from anywhere else. The app’s twelve are derived from the ones you give: the backgrounds and the text from the two extremes, the four accents by hue — green for what is fine, red for what deletes — and any that are missing get made by rotating the most colourful one in the palette, so it stays in the family.':
    ', o una riga di colori copiati da qualunque altro posto. I dodici dell’app si ricavano da quelli che ci sono: i fondi e i testi dalle due estremita’, i quattro accenti per tinta — verde a cio’ che va bene, rosso a cio’ che elimina, e chi manca viene fabbricato ruotando il piu’ colorato della tavolozza, cosi’ resta di famiglia.',
  ', the same without': ', lo stesso senza',
  '. Green, amber, red and the bright colour stay as they are: they say what a button does before anyone reads it, and a palette does not know what they mean. They can be changed one by one, below.':
    '. Verde, ambra, rosso e il colore vivo restano quelli che sono: dicono cosa fa un pulsante prima che uno lo legga, e una tavolozza non sa che significato hanno. Cambiarli si puo’ uno per uno, qui sotto.',
  '"{indirizzo}" is not a valid address.': '"{indirizzo}" non e’ un indirizzo valido.',
  '«{campo}» goes from {minimo} to {massimo}{unita} — you asked for {chiesto}{unitaChiesta}':
    '«{campo}» sta fra {minimo} e {massimo}{unita} — hai chiesto {chiesto}{unitaChiesta}',
  '«{campo}» wants a number{unita}, not "{valore}"':
    '«{campo}» vuole un numero{unita}, non "{valore}"',
  '«{chiave}» is not a setting that can be changed from here':
    '«{chiave}» non e’ una impostazione modificabile da qui',
  '«{chiave}» must be text': '«{chiave}» deve essere un testo',
  '«auto» guesses from the address: Responses on OpenAI’s domain, /chat/completions anywhere else. Force it by hand only in the in-between cases, like a proxy to OpenAI on your own domain.':
    '«auto» indovina dall’indirizzo: Responses sul dominio di OpenAI, /chat/completions ovunque altro. Si forza a mano solo nei casi in mezzo, come un proxy verso OpenAI su un dominio proprio.',
  '«cosa» must be chiamata or schermo': '«cosa» dev’essere chiamata o schermo',
  '«fotogrammi»: motion is kept and resolution drops — the picture softens but does not stutter. «nitidezza»: resolution is kept and frames drop — the text stays readable, motion becomes a slide now and then. Either way «Code and text» stays sharp: it is the only preset that exists to be read, and there a stuttering video costs less than an unreadable line.':
    '«fotogrammi»: si tiene il movimento e scende la risoluzione — l’immagine si ammorbidisce ma non va a scatti. «nitidezza»: si tiene la risoluzione e cadono i fotogrammi — il testo resta leggibile, il movimento diventa una diapositiva ogni tanto. In entrambi i casi «Codice e testo» resta nitido: e’ l’unico preset che esiste per essere letto, e li’ un video a scatti costa meno di una riga illeggibile.',
  '«Free»: anyone records, and whoever does not consent stays out of the audio. «Everyone’s consent»: it does not start until everyone in the room has answered, and stops if someone who has not said yes comes in. «Forbidden»: the button is not there. It applies to the real app; a modified program or OBS open alongside record anyway, and no setting can change that.':
    '«Libera»: chiunque registra, e chi non acconsente resta fuori dall’audio. «Consenso di tutti»: non parte finche’ qualcuno in stanza non ha risposto, e si ferma se entra chi non ha detto di si’. «Vietata»: il pulsante non c’e’. Vale per l’applicazione vera; un programma modificato o OBS aperto di fianco registrano lo stesso, e nessuna impostazione puo’ cambiarlo.',
  '«istanza»: the server’s key works for everyone, and you pay. «utente»: everyone connects their own and uses their own credit. «mista»: whoever has one uses theirs, the others fall back on yours.':
    '«istanza»: la chiave del server vale per tutti, e paghi tu. «utente»: ognuno collega la propria e consuma il proprio credito. «mista»: chi ce l’ha usa la sua, gli altri ricadono sulla tua.',
  '«tutti» offers what you have configured. «spotify» or «biblioteca» offer only one even if both are there: it is for deciding, not configuring. A company that does not want third-party personal accounts on its network sets «biblioteca».':
    '«tutti» offre quello che hai configurato. «spotify» o «biblioteca» ne offrono uno solo anche se ci sono entrambi: serve a decidere, non a configurare. Un’azienda che non vuole account personali di terzi sulla propria rete mette «biblioteca».',
  '«tutti»: anyone inside the space uploads, and the brake is the two ceilings below — how many in all and how many each. «admin»: you put the soundboard together, and it applies to every space on the instance; the others just press it, and the two per-person ceilings no longer count for anyone. Changing it deletes nothing: sounds already uploaded stay where they are.':
    '«tutti»: carica chiunque sia dentro allo spazio, e il freno sono i due tetti qui sotto — quanti in tutto e quanti a testa. «admin»: la pulsantiera la componi tu, e vale per tutti gli spazi dell’istanza; gli altri la premono e basta, e i due tetti a testa non contano piu’ per nessuno. Cambiarlo non cancella niente: i suoni gia’ caricati restano dove sono.',
  '{chi} and {altro} are typing…': '{chi} e {altro} stanno scrivendo…',
  '{chi} does not want to be recorded.': '{chi} non vuole essere registrato.',
  '{chi} is recording {cosa}': '{chi} sta registrando {cosa}',
  '{chi} is typing…': '{chi} sta scrivendo…',
  '{cosa} not found': '{cosa} inesistente',
  '{giorno} at {ora}': '{giorno} alle {ora}',
  '{ms} ms to the server': '{ms} ms verso il server',
  '{nome} — {misura} real pixels': '{nome} — {misura} pixel veri',
  '{nome} — {quanti} spaces': '{nome} — {quanti} spazi',
  '{nome} — not connected': '{nome} — non collegato',
  '{nome} — open the list': '{nome} — apri l’elenco',
  '{nome} — switch server': '{nome} — cambia server',
  '{nome} — the exact level is in the right-click menu':
    '{nome} — il livello preciso sta nel menu del tasto destro',
  '{nome} (maybe)': '{nome} (forse)',
  '{nome} cannot right now.': '{nome} adesso non puo’.',
  '{nome} declined the call.': '{nome} ha rifiutato la chiamata.',
  '{nome} did not answer.': '{nome} non ha risposto.',
  '{nome} does not respond: the Windows default is running in its place. The choice stays saved — plug it back in and it goes back to how it was.':
    '{nome} non risponde: al suo posto sta andando il predefinito di Windows. La scelta resta salvata — ricollegandolo, torna com’era.',
  '{nome} joined': '{nome} e’ entrato',
  '{nome} weighs {peso} and the limit is {limite}. For big files a link works better than an attachment.':
    '{nome} pesa {peso} e il limite e’ {limite}. Per file grossi conviene un collegamento invece dell’allegato.',
  '{nome}, in hexadecimal': '{nome}, in esadecimale',
  '{nome}. Open the list of problems.': '{nome}. Apri l’elenco dei problemi.',
  '{nomi} do not respond: the Windows defaults are running in their place. The choices stay saved — plug them back in and they go back to how they were.':
    '{nomi} non rispondono: al loro posto stanno andando i predefiniti di Windows. Le scelte restano salvate — ricollegandoli, tornano come erano.',
  '{nuova} is out. Yours is {tua}.': 'C’e’ la {nuova}. La tua e’ la {tua}.',
  '{ore}h expected, reached': '{ore}h attese, raggiunte',
  '{quante} hours left': 'ancora {quante} ore',
  '{quanti} attachment(s)': '{quanti} allegato/i',
  '{quanti} colours read': '{quanti} colori letti',
  '{quanti} days': '{quanti} giorni',
  '{quanti} days left': 'ancora {quanti} giorni',
  '{quanti} files did not get in:': '{quanti} file non sono entrati:',
  '{quanti} files were already there: I left them alone.':
    '{quanti} file c’erano gia’: li ho lasciati stare.',
  '{quanti} files were long:': '{quanti} file erano lunghi:',
  '{quanti} min left': 'ancora {quanti} min',
  '{quanti} people': '{quanti} persone',
  '{quanti} people ({nomi})': '{quanti} persone ({nomi})',
  '{quanti} people are typing…': 'in {quanti} stanno scrivendo…',
  '{quanti} permissions': '{quanti} permessi',
  '{quanti} pinned messages': '{quanti} messaggi fissati',
  '{quanti} running: open the list': '{quanti} in corso: apri l’elenco',
  '{quanti} shared audio: volumes and mute': '{quanti} audio condivisi: volumi e muto',
  '{quanti}d': '{quanti}g',
  '{quanti}h': '{quanti}h',
  '{quanti}m': '{quanti}m',
  '{quanto} missing of the {ore}h expected': 'Ne mancano {quanto} sulle {ore}h attese',
  '{quanto}, then you go back online on your own.': '{quanto}, poi torni online da solo.',
  '{secondi}s in memory': '{secondi}s in memoria',
  '{servizio} is connected. You can close this page.':
    '{servizio} e’ collegato. Puoi chiudere questa pagina.',
  '{si} of {tutti}': '{si} su {tutti}',
  '{si} of {tutti} said yes': '{si} su {tutti} hanno detto di si’',
  '{suono} confused with {altro} ({percento}% recognised in the other takes)':
    '{suono} confusa con {altro} ({percento}% riconosciuta nelle altre prese)',
  '{usati} of {massimo} used': '{usati} di {massimo} usati',
  '{usati} used, no limit': '{usati} usati, senza limite',
  '{usati}/{massimo} used': '{usati}/{massimo} usati',
  '{versione} is ready.': 'La {versione} e’ pronta.',
  '+ role': '+ ruolo',
  '0 means no limit, and it is the default: the room fills up as long as the line holds. A number tells the SFU, which from then on refuses whoever arrives on top — and refuses them before they get in, not by throwing someone out. It applies from the next time a room is born: the ones alive now keep the number they were born with, and die five minutes after the last one leaves.':
    '0 vuol dire nessun limite, ed e’ il default: la stanza si riempie finche’ la linea regge. Un numero lo dice alla SFU, che da li’ in poi rifiuta chi arriva in piu’ — e lo rifiuta prima che entri, non buttando fuori qualcuno. Vale dalla prossima volta che una stanza nasce: quelle vive adesso tengono il numero con cui sono nate, e muoiono cinque minuti dopo l’uscita dell’ultimo.',
  '1 colour read': '1 colore letto',
  '1 day left': 'ancora 1 giorno',
  '1 hour': '1 ora',
  '1 hour left': 'ancora 1 ora',
  '1 minute -- a whole speech': '1 minuto — un discorso intero',
  '1 person': '1 persona',
  '1. No shouting.': '1. Non si urla.',
  '10 minutes': '10 minuti',
  '12 hours': '12 ore',
  '128 kbit/s. For slow lines.': '128 kbit/s. Per linee lente.',
  '15 minutes -- half a meeting': '15 minuti — mezza riunione',
  '15 seconds -- one sentence': '15 secondi — una frase',
  '2 minutes': '2 minuti',
  '2. Links go in the right channel.': '2. I link si mettono nel canale giusto.',
  '24 hours': '24 ore',
  '256 kbit/s. Near indistinguishable, half the bandwidth.':
    '256 kbit/s. Quasi indistinguibile, meta’ della banda.',
  '3 hours': '3 ore',
  '30 minutes': '30 minuti',
  '30 seconds -- an exchange': '30 secondi — uno scambio',
  '5 minutes': '5 minuti',
  '510 kbit/s stereo. Music, no compromises.': '510 kbit/s stereo. Musica, senza compromessi.',
  '587 is the normal one: it starts in plain text and moves to TLS as soon as the server offers it. Use 465 only with the switch below turned on.':
    '587 e’ quella normale: si parte in chiaro e si passa a TLS appena il server lo offre. Usa 465 solo con l’interruttore qui sotto acceso.',
  '6 hours': '6 ore',
  'a channel': 'un canale',
  'a channel that is no longer there': 'un canale che non c’e’ piu’',
  'A character that speaks': 'Un personaggio che parla',
  'A chosen device is not responding': 'Un dispositivo scelto non risponde',
  'A code for several people lets in anyone who holds it, until it runs out or expires. Forwarded into a group chat, the group comes in.':
    'Un codice per piu’ persone entra chiunque ce l’abbia, finche’ non si esaurisce o scade. Inoltrato in una chat di gruppo, ci entra il gruppo.',
  'A code for several people lets in anyone who holds it, until it runs out. Forwarded into a group chat, the group comes in.':
    'Un codice per piu’ persone entra chiunque ce l’abbia, finche’ non si esaurisce. Inoltrato in una chat di gruppo, ci entra il gruppo.',
  'A code to pass to whoever you want to let in here.':
    'Un codice da passare a chi vuoi far entrare qui.',
  'A code with no expiry stays good until it runs out of uses or until you cancel it: once it is out there, it is out there for good. The list below is where you close it when it has done its job.':
    'Un codice che non scade resta buono finche’ non finisce gli usi o finche’ non lo annulli tu: se gira, gira per sempre. Qui sotto c’e’ l’elenco per chiuderlo quando ha fatto il suo.',
  'a confirmed address is needed first': 'prima serve un indirizzo confermato',
  'A folder of music files on the NAS, mounted inside the container. The server reads it: title, artist, album and duration come from the tags written inside the files, not from the name. Nobody touches the files — they are only read.':
    'Una cartella di file musicali sul NAS, montata dentro al container. La legge il server: titolo, artista, album e durata vengono dai tag scritti dentro ai file, non dal nome. I file non li tocca nessuno — si leggono e basta.',
  'A grouping in the channel column.': 'Un raggruppamento nella colonna dei canali.',
  'A line or two. Whoever opens an invite sees it, before deciding whether to come in.':
    'Una riga o due. Si vede a chi apre un invito, prima di decidere se entrare.',
  'A megabyte comfortably holds six seconds of good-quality mp3. The server checks the ceiling when the sound is added, and the app says so before uploading: whoever picks a file that is too big knows straight away, with how much would fit.':
    'Un megabyte tiene comodamente sei secondi di mp3 a buona qualita’. Il tetto lo controlla il server quando il suono viene aggiunto, e l’applicazione lo dice prima di caricare: chi sceglie un file troppo grosso lo sa subito, con scritto quanto ci starebbe.',
  'a message further back': 'un messaggio piu’ indietro',
  'A moderator removed you from the room.': 'Un moderatore ti ha tolto dalla stanza.',
  'A moment of silence...': 'Un attimo di silenzio…',
  'a name is needed': 'serve un nome',
  'A palette for each deficiency, and two knobs on top of it: how loaded the colours are, and how much light they carry.':
    'Una tavolozza per ogni carenza, e sopra due manopole: quanto sono cariche le tinte, e quanta luce portano.',
  'A palette from coolors.co': 'Una tavolozza da coolors.co',
  'a participant': 'un partecipante',
  'A real gain, applied before the voice leaves. Above 100% it really does go up — it is the only way for a weak microphone — but beyond 150% the hiss rises along with the voice. It can be moved during a call, with no interruption.':
    'Un guadagno vero, applicato prima che la voce parta. Sopra il 100% si alza davvero — e’ l’unica strada per un microfono debole — ma oltre il 150% sale anche il fruscio insieme alla voce. Si sposta durante una chiamata, senza interruzioni.',
  'A window sends the audio of its application, as it comes from the Windows volume mixer. A whole screen sends every application except PulseTalk.':
    'Una finestra manda l’audio della sua applicazione, come esce dal mixer del volume di Windows. Uno schermo intero manda tutte le applicazioni tranne PulseTalk.',
  'a removed message cannot be pinned': 'un messaggio rimosso non si fissa',
  'A ring of sound that overwrites itself: no file, no disk, no server, and it vanishes when you leave the room. Ctrl+Shift+R plays it back, even while you are reading a chat. It is still other people’s voice: while it is on, the room says so at the top.':
    'Un anello di suono che si sovrascrive da solo: niente file, niente disco, niente server, e sparisce uscendo dalla stanza. Ctrl+Shift+R lo risuona, anche mentre stai leggendo una chat. Resta pur sempre la voce di altre persone: finche’ e’ acceso, la stanza lo dichiara in alto.',
  'A share': 'Una condivisione',
  'A shared music queue.': 'Una coda musicale condivisa.',
  'A single key, the server’s own.': 'Una chiave sola, quella del server.',
  'A single service for three things: call transcription, the AI in the chats, and images. The address and the key apply to all three; the models turn on one feature each.':
    'Un solo servizio per tre cose: la trascrizione delle chiamate, l’AI nelle chat e le immagini. L’indirizzo e la chiave valgono per tutte e tre; i modelli accendono una funzione ciascuno.',
  'a sound cannot exceed {mb} MB': 'un suono non puo’ superare {mb} MB',
  'a sound must be an audio file': 'un suono dev’essere un file audio',
  'A tile on the main screen for every direct message, above everything. It only shows up when PulseTalk is minimised or on another monitor: in front of your eyes the message is already visible in its column.':
    'Un riquadro sullo schermo principale a ogni messaggio diretto, sopra a tutto. Compare solo quando PulseTalk e’ ridotta a icona o sta su un altro monitor: davanti agli occhi il messaggio si vede gia’ nella sua colonna.',
  'a title is needed': 'serve un titolo',
  'a valid token is needed': 'serve un token valido',
  'A video like any other. It is the right answer for a screen, a window or a webcam.':
    'Un video come tutti gli altri. E’ la risposta giusta per uno schermo, una finestra o una webcam.',
  'A visible outline around every button, panel and menu. It is an outline and not a border: it is drawn on top, so nothing moves when you turn it on.':
    'Un contorno visibile intorno a ogni pulsante, pannello e menu. E’ un contorno e non un bordo: si disegna sopra, quindi niente si sposta quando lo accendi.',
  'A voice channel, if the event has somewhere to meet.':
    'Un canale vocale, se l’evento ha un posto dove ritrovarsi.',
  'about to expire': 'sta per scadere',
  'above': 'sopra',
  'Accept {nome}': 'Accetta {nome}',
  'Accessibility': 'Accessibilita’',
  'Account': 'Account',
  'Achromatopsia': 'Acromatopsia',
  'Action': 'Azione',
  'active': 'attivo',
  'Active device': 'Dispositivo attivo',
  'Actually asks the service something, with the configuration as published.':
    'Chiede davvero qualcosa al servizio, con la configurazione gia’ pubblicata.',
  'Add': 'Aggiungi',
  'Add a role to {nome}': 'Aggiungi un ruolo a {nome}',
  'Add an address': 'Aggiungi un indirizzo',
  'Add an exception': 'Aggiungi un’eccezione',
  'Add by username': 'Aggiungi per nome utente',
  'Add someone': 'Aggiungi qualcuno',
  'Add someone…': 'Aggiungi qualcuno…',
  'Address': 'Indirizzo',
  'Address confirmed.': 'Indirizzo confermato.',
  'Address or colours': 'Indirizzo o colori',
  'Address removed.': 'Indirizzo tolto.',
  'admin': 'admin',
  'Admin — creates rooms, moderates, invites': 'Admin — crea stanze, modera, invita',
  'Admins pick the duration each time; for everyone else it is this one.':
    'Chi amministra sceglie la durata ogni volta; per gli altri e’ questa.',
  'AI Chat mode': 'Modalità AI Chat',
  'AI Chat not configured': 'AI Chat non configurata',
  'AI features are not installed in direct conversations':
    'le funzioni AI non si installano nelle conversazioni dirette',
  'AI Image mode': 'Modalità AI Image',
  'AI is paid per use, and it is the only thing in here where whoever uses it can pay for it themselves. Whoever connects theirs writes it in their own settings: it stays there, and yours is not touched.':
    'L’AI si paga a consumo, ed e’ l’unica cosa qui dentro dove chi la usa puo’ pagarsela da se’. Chi collega la sua la scrive nelle proprie impostazioni: resta li’, e la tua non viene toccata.',
  'AI provider not configured': 'provider AI non configurato',
  'AI provider quota or limit used up': 'quota o limite del provider AI esaurito',
  'AI provider unreachable': 'provider AI non raggiungibile',
  'AI request cancelled or timed out': 'richiesta AI annullata o scaduta',
  'AI Search': 'AI Ricerca',
  'AI summary not configured': 'riassunto AI non configurato',
  'All audio settings': 'Tutte le impostazioni audio',
  'All messages': 'Tutti i messaggi',
  'Allow': 'Permetti',
  'Along with the video': 'Insieme al video',
  'Application audio': 'Audio delle applicazioni',
  'already belongs to someone else. It is not a problem with your account: every server has its own list of names, and here this one is taken. Pick another — it stays yours on this server only.':
    'e’ gia’ di qualcun altro. Non e’ un problema del tuo account: ogni server ha il suo elenco di nomi, e qui questo e’ occupato. Scegline un altro — resta il tuo solo per questo server.',
  'Already connected': 'Gia’ collegati',
  'Already have an account here?': 'Hai gia’ un account qui?',
  'already here': 'gia’ qui',
  'Always': 'Sempre',
  'Always off': 'Sempre spenta',
  'Always off, even in voice mode. With speakers on, other people will hear themselves come back.':
    'Spenta sempre, anche in modo voce. Con le casse accese gli altri si sentiranno tornare indietro.',
  'Always on': 'Sempre accesa',
  'Always on, even in music mode. For people playing through speakers instead of headphones.':
    'Accesa sempre, anche in modo musica. Serve a chi suona dalle casse invece che dalle cuffie.',
  'Always the same': 'Sempre uguali',
  'an emoji is needed': 'serve una emoji',
  'an HTTP/HTTPS URL without credentials is needed': 'serve un URL HTTP/HTTPS senza credenziali',
  'an invite code is needed': 'serve un codice di invito',
  'An invite code, and the credentials are yours.':
    'Un codice di invito, e poi le credenziali sono tue.',
  'An invite key': 'Una chiave d’invito',
  'And this is small print, the kind under the buttons.':
    'E questa e’ una scritta piccola, di quelle sotto ai pulsanti.',
  'and type in the code that appears.': 'e scrivi qui il codice che compare.',
  'Android app. Microphone, camera, messages and calls talk straight to your PulseTalk server.':
    'App Android. Microfono, camera, messaggi e chiamate usano direttamente il tuo server PulseTalk.',
  'Android did not deliver the first frame of the screen.':
    'Android non ha consegnato il primo fotogramma dello schermo.',
  'Android will show its own confirmation after you press Share. The screen video is sent; the audio of other apps is not included.':
    'Android mostrera’ la conferma di sistema dopo aver premuto Condividi. Viene trasmesso il video dello schermo; l’audio delle altre app non e’ incluso.',
  'Answer': 'Rispondi',
  'Anyone with the permission can create events on their own':
    'Chi ha il permesso puo’ creare eventi da solo',
  'API key': 'Chiave API',
  'Appearance': 'Aspetto',
  'Applause': 'Applauso',
  'Application': 'Applicazione',
  'Applications': 'Applicazioni',
  'Artificial intelligence': 'Intelligenza artificiale',
  'As the mode says': 'Come il modo',
  'Ask': 'Chiedi',
  'Ask everyone for permission': 'Chiedi il permesso a tutti',
  'Ask the AI something': 'Chiedi qualcosa all’AI',
  'Ask the AI without sending the prompt as a normal message':
    'Chiedi all’AI senza inviare il prompt come messaggio normale',
  'At least 10 characters.': 'Almeno 10 caratteri.',
  'At least three letters.': 'Almeno tre lettere.',
  'At most ten results per search.': 'Al massimo dieci risultati per ricerca.',
  'Attach a file': 'Allega un file',
  'attachment': 'allegato',
  'attachment not found': 'allegato inesistente',
  'attachment unavailable': 'allegato non disponibile',
  'Audio': 'Audio',
  'Audio from {nome}': 'Audio di {nome}',
  'Audio only': 'Solo audio',
  'Audio quality': 'Qualita’ audio',
  'Audio settings': 'Impostazioni audio',
  'Authorisation cancelled: {motivo}': 'Autorizzazione annullata: {motivo}',
  'Auto Writer': 'Auto Writer',
  'Auto Writer has already been requested': 'Auto Writer e’ gia’ stato richiesto',
  'Auto Writer is not active': 'Auto Writer non e’ attivo',
  'Auto Writer is not available': 'Auto Writer non e’ disponibile',
  'Auto Writer is used in a voice channel': 'Auto Writer si usa in un canale vocale',
  'Auto Writer not active': 'Auto Writer non attivo',
  'Auto Writer not available: no transcription model configured on the server.':
    'Auto Writer non disponibile: nessun modello di trascrizione configurato sul server.',
  'Auto Writer: put what is said in writing':
    'Auto Writer: metti per iscritto quello che si dice',
  'auto-mute off': 'automute spento',
  'Auto-mute threshold': 'Soglia dell’automute',
  'Auto-start and global shortcuts only exist in the installed app: they are the two things a web page cannot do, and rightly so.':
    'Avvio automatico e scorciatoie globali esistono solo nell’app installata: sono le due cose che una pagina web non puo’ fare, ed e’ giusto cosi’.',
  'Avatar size': 'Dimensioni dell’avatar',
  'Back to {canale} — {spazio}': 'Torna in {canale} — {spazio}',
  'Back to 100%': 'Torna a 100%',
  'Back to live': 'Torna al vivo',
  'Back to servers and channels': 'Torna a server e canali',
  'Back to the {nome} preset': 'Torna al preset {nome}',
  'Back to the call': 'Torna alla chiamata',
  'Back to the columns': 'Torna alle colonne',
  'Back to the video settings': 'Torna alle impostazioni video',
  'Back to this one': 'Torna a questa',
  'backgrounds, borders and text': 'fondi, bordi e testi',
  'Backtick (`)': 'Accento grave (`)',
  'Ban': 'Bandisci',
  'Ban {nome}?': 'Bandisci {nome}?',
  'Banned ({quanti})': 'Banditi ({quanti})',
  'before the hash in the address.': 'prima del cancelletto nell’indirizzo.',
  'below': 'sotto',
  'Beyond a few seconds it is no longer an effect but a track, and for that there is the music session — which pauses, skips and does not start on top of whoever is talking. The app measures the duration by decoding the file before sending it, so a file that is too long is stopped before it takes up the line.':
    'Oltre i pochi secondi non e’ piu’ un effetto ma un brano, e per quello c’e’ la sessione musicale — che si mette in pausa, si salta e non parte addosso a chi sta parlando. La durata la misura l’applicazione decodificando il file prima di mandarlo, quindi un file troppo lungo viene fermato prima di occupare la linea.',
  'Blow «fff», twice for about a second, without saying «eff»':
    'Soffia «fff», due volte per circa un secondo, senza dire «effe»',
  'Blue and yellow. Green and red are left alone; blue turns violet, and amber goes pale so it stays clear of red.':
    'Blu e giallo. Verde e rosso si lasciano stare; il blu passa al viola, e l’ambra si schiarisce per non finire sul rosso.',
  'bot not installed in this space': 'bot non installato in questo spazio',
  'bots do not use the friends system': 'i bot non usano il sistema di amicizie',
  'Break up the folder': 'Sciogli la cartella',
  'Bring to the front': 'Metti a fuoco',
  'Browser source': 'Browser source',
  'Browser source -- they have not agreed yet': 'Browser source — non ha ancora acconsentito',
  'Browser source -- they said no': 'Browser source — ha detto di no',
  'by {chi}': 'da {chi}',
  'by {nome}': 'di {nome}',
  'Calibrated on your voice: {quante} takes per letter.':
    'Tarata sulla tua voce: {quante} prese per lettera.',
  'Calibrated, but with the old system.': 'Tarata, ma con il sistema vecchio.',
  'Calibration saved. The check takes tell the recorded letters apart; now try speaking normally.':
    'Taratura salvata. Le prese di verifica distinguono le lettere registrate; prova ora a parlare normalmente.',
  'Calibration saved. Worth redoing: {quali}. You can redo single letters below.':
    'Taratura salvata. Da riprovare: {quali}. Puoi rifare le singole lettere qui sotto.',
  'Call {nome}': 'Chiama {nome}',
  'Call ended.': 'Chiamata terminata.',
  'Calls': 'Chiamate',
  'camera': 'telecamera',
  'Camera': 'Camera',
  'Camera blocked by {chi}.': 'Telecamera bloccata da {chi}.',
  'Camera blocked.': 'Telecamera bloccata.',
  'Camera off': 'Camera spenta',
  'Camera on': 'Camera accesa',
  'cancel': 'annulla',
  'Cancel': 'Annulla',
  'Cancel the call': 'Annulla la chiamata',
  'Cancel the generation': 'Annulla generazione',
  'Cancel the reply': 'Annulla la risposta',
  'Cancel the request to {nome}': 'Annulla la richiesta a {nome}',
  'Cancel this invite': 'Annulla questo invito',
  'cancelled': 'annullato',
  'Capabilities the model uses while answering, on top of what it already knows.':
    'Capacita’ che il modello usa mentre risponde, oltre a quello che sa gia’.',
  'Caps Lock': 'Bloc Maiusc',
  'Careful': 'Attenzione',
  'Categories and channels': 'Categorie e canali',
  'Category': 'Categoria',
  'category not found': 'categoria inesistente',
  'category not found in this space': 'categoria inesistente in questo spazio',
  'Category of {nome}': 'Categoria di {nome}',
  'change': 'cambia',
  'Change': 'Cambia',
  'Change it': 'Cambialo',
  'Change the address': 'Cambia indirizzo',
  'Change the audio source': 'Cambia sorgente audio',
  'Change the name and emoji': 'Cambia nome ed emoji',
  'Change the password': 'Cambia la password',
  'Change the photo': 'Cambia foto',
  'Change what I am sharing': 'Cambia cosa sto condividendo',
  'Change window or screen': 'Cambia finestra o schermo',
  'Changing the password closes the sessions on every other device. This one stays open.':
    'Cambiare la password chiude le sessioni su tutti gli altri dispositivi. Questo resta aperto.',
  'Channel': 'Canale',
  'Channel duration': 'Durata del canale',
  'Channel name': 'Nome del canale',
  'channel not found': 'canale inesistente',
  'channel not found in this space': 'canale inesistente in questo spazio',
  'Chat': 'Chat',
  'Chat model': 'Modello di chat',
  'Check now': 'Controlla adesso',
  'Checking the GIF service…': 'Controllo il servizio GIF…',
  'Checking whether there is a new version…': 'Controllo se c’e’ una versione nuova…',
  'Checking your session…': 'Controllo la sessione…',
  'checking…': 'controllo…',
  'Checking...': 'Controllo…',
  'Checking…': 'Guardo se c’e’…',
  'Choose a username.': 'Scegli un nome utente.',
  'Choose what to record': 'Scegli cosa registrare',
  'Choose your credentials': 'Scegli le tue credenziali',
  'chosen microphone could not be opened: fell back on the system default':
    'microfono scelto non apribile: ripiegato sul predefinito di sistema',
  'chunk out of place': 'pezzo fuori posto',
  'Clap': 'Applaudi',
  'Clap — or hit the space bar': 'Applaudi — o premi la barra spaziatrice',
  'Clear': 'Cancella',
  'Client ID and secret are the app registered on Spotify, and one per server is needed — not one per person. The personal account already connects by itself: everyone signs in with their own when they start listening. The library, instead, belongs to the server and has nothing to connect: whoever joins the call hears it.':
    'Client ID e secret sono l’applicazione registrata su Spotify, e ne serve una per server — non una per persona. L’account personale si collega gia’ da se’: ognuno entra con il proprio quando avvia l’ascolto. La biblioteca invece e’ del server, e non ha niente da collegare: chi entra in chiamata la sente.',
  'Close': 'Chiudi',
  'All spaces': 'Tutti gli spazi',
  'Spaces': 'Spazi',
  'In the call · {canale}': 'In chiamata · {canale}',
  'No spaces yet.': 'Ancora nessuno spazio.',
  'Close Auto Writer': 'Chiudi Auto Writer',
  'Close the channel chat': 'Chiudi la chat del canale',
  'Close the microphone': 'Chiudi il microfono',
  'Close the server settings': 'Chiudi le impostazioni del server',
  'Close the session': 'Chiudi la sessione',
  'Close the settings': 'Chiudi le impostazioni',
  'Close the video for everyone': 'Chiudi il video per tutti',
  'Close the whisper': 'Chiudi il sussurro',
  'Close the whisper: back to speaking to everyone':
    'Chiudi il sussurro: si torna a parlare a tutti',
  'Close this share for everyone': 'Chiudi questa condivisione per tutti',
  'Close watch and listen together': 'Chiudi guarda e ascolta insieme',
  'code already used': 'codice gia’ usato',
  'code expired': 'codice scaduto',
  'Colour': 'Colore',
  'Colour {colore}': 'Colore {colore}',
  'Colour blindness': 'Daltonismo',
  'Colours and outlines': 'Colori e contorni',
  'coming…': 'arriva…',
  'Compact': 'Compatta',
  'Completely still': 'Fermo del tutto',
  'Confirm': 'Conferma',
  'confirmed': 'confermato',
  'Connect': 'Collega',
  'Connect {servizio}': 'Collega {servizio}',
  'Connect a device': 'Collega un dispositivo',
  'Connect another server': 'Collega un altro server',
  'Connected devices': 'Dispositivi collegati',
  'connected, ends in {coda} — type to replace it':
    'collegata, finisce con {coda} — scrivi per sostituirla',
  'connecting...': 'mi collego…',
  'Connecting to the call…': 'Mi collego alla chiamata…',
  'Connection': 'Collegamento',
  'Connection failed.': 'Collegamento fallito.',
  'Consent': 'Consenso',
  'consent to transcription is missing': 'manca il consenso alla trascrizione',
  'content generated by the AI': 'contenuto generato dall’AI',
  'Continue': 'Continua',
  'ControlLeft': 'ControlLeft',
  'conversation not found': 'conversazione inesistente',
  'copied': 'copiato',
  'Copied': 'Copiato',
  'Copy': 'Copia',
  'Copy it now: the server only keeps its fingerprint, and there is no way to read it again.':
    'Copialo adesso: il server ne conserva solo l’impronta, e non c’e’ modo di rileggerlo.',
  'Copy the browser source link': 'Copia il link della browser source',
  'Copy the code': 'Copia il codice',
  'Copy the link': 'Copia il link',
  'Copy the ready-made link': 'Copia il link pronto',
  'Copy the report': 'Copia il rapporto',
  'Copy the text': 'Copia il testo',
  'Create': 'Crea',
  'Create an account': 'Crea un account',
  'Create an event': 'Crea evento',
  'Create an invite': 'Genera un invito',
  'Create the account': 'Crea l’account',
  'Create the account and connect': 'Crea l’account e collega',
  'Create the code': 'Crea il codice',
  'Current password': 'Password attuale',
  'Custom': 'Personalizzata',
  'Custom duration in minutes': 'Durata personalizzata in minuti',
  'Danger zone': 'Zona pericolosa',
  'Dark': 'Scuro',
  'Dark background': 'Fondo scuro',
  'days must be between 1 and {massimo}, or 0 for an invite that never expires':
    'i giorni devono stare fra 1 e {massimo}, oppure 0 per un invito che non scade',
  'Deafened': 'Sordina',
  'Deafened off': 'Sordina spenta',
  'Deafened on': 'Sordina accesa',
  'Decline': 'Rifiuta',
  'Decline {nome}': 'Rifiuta {nome}',
  'Default': 'Predefinita',
  'Default notifications': 'Notifiche di serie',
  'Default quality': 'Qualita’ di serie',
  'default roles cannot be deleted': 'i ruoli predefiniti non si cancellano',
  'Delete': 'Elimina',
  'Delete “{titolo}”?': 'Elimini “{titolo}”?',
  'Delete {nome}': 'Elimina {nome}',
  'Delete {nome}: there is no going back': 'Elimina {nome}: non si torna indietro',
  'Delete {nome}?': 'Elimini {nome}?',
  'Delete the channel {nome}': 'Elimina il canale {nome}',
  'Delete the role {nome}': 'Elimina il ruolo {nome}',
  'Delete the role {nome}?': 'Elimini il ruolo {nome}?',
  'Delete this server': 'Elimina questo server',
  'Deleting the server erases channels, messages, attachments, roles and events. There is no bin: what goes, goes.':
    'Eliminare il server cancella canali, messaggi, allegati, ruoli ed eventi. Non c’e’ un cestino: cio’ che sparisce sparisce.',
  'Delivered': 'Consegnato',
  'Density moves the size of the boxes too, not just the gaps between them: a button that stays the same size while the space around it tightens does not make a more compact interface, it makes the same interface narrower.':
    'La densita’ muove anche le misure delle scatole, non solo i vuoti fra loro: un pulsante che resta grande uguale mentre lo spazio attorno si stringe non fa un’interfaccia piu’ compatta, fa la stessa interfaccia piu’ stretta.',
  'Describe the image to generate': 'Descrivi l’immagine da generare',
  'Description': 'Descrizione',
  'Deuteranopia': 'Deuteranopia',
  'Device': 'Dispositivo',
  'Devices': 'Dispositivi',
  'Dialect': 'Dialetto',
  'Direct message tiles': 'Riquadri dei messaggi diretti',
  'Direct messages': 'Messaggi diretti',
  'Disabled': 'Disattivato',
  'disconnect': 'disconnetti',
  'Disconnect': 'Scollega',
  'Disconnect {nome}?': 'Scolleghi {nome}?',
  'Dismiss the notice': 'Chiudi l’avviso',
  'Display name': 'Nome visibile',
  'Do not disturb': 'Non disturbare',
  'Don’t have one? There is no public directory to pick from: ask whoever invited you for the address.':
    'Non ce l’hai? Non c’e’ un elenco pubblico da cui sceglierne uno: chiedi l’indirizzo a chi ti ha invitato.',
  'Done': 'Fatto',
  'Done. Every session open with this account has been closed, on other devices too.':
    'Fatto. Sono state chiuse tutte le sessioni aperte con questo account, anche sugli altri dispositivi.',
  'Download': 'Scarica',
  'Download {versione}': 'Scarica la {versione}',
  'Download the translation sheet': 'Scarica il foglio della traduzione',
  'Downloading {versione}…': 'Scarico la {versione}…',
  'Downloading PulseTalk {versione}…': 'Scarico PulseTalk {versione}…',
  'Downloading…': 'Scarico…',
  'Duration': 'Durata',
  'Duration and number of uses are decided by whoever administers the server:':
    'Durata e numero di usi li decide chi amministra il server:',
  'Earlier spaces': 'Gli spazi di prima',
  'Echo cancellation': 'Cancellazione dell’eco',
  'echo cancelled': 'eco cancellata',
  'Echo cancelled, noise suppressed. For meetings.':
    'Eco cancellata, rumore soppresso. Per le riunioni.',
  'echo untouched': 'eco non toccata',
  'Edit': 'Modifica',
  'Edit {nome}': 'Modifica {nome}',
  'Edit the character': 'Modifica il personaggio',
  'Edit the event': 'Modifica evento',
  'edited': 'modificato',
  'Eight characters. Good for two minutes.': 'Otto caratteri. Vale due minuti.',
  'Email address': 'Indirizzo di posta',
  'Empty means the default one: {indirizzo}. Change it if your key belongs to another service.':
    'Vuoto vuol dire quello di casa: {indirizzo}. Cambialo se la tua chiave e’ di un altro servizio.',
  'Empty means the local one.': 'Vuoto vuol dire quello di casa.',
  'Empty.': 'Vuota.',
  'Empty. Anyone in the call can add tracks, even without the controls.':
    'Vuota. Chi e’ in chiamata puo’ aggiungere brani, anche senza poter comandare.',
  'Encrypted from the first byte (port 465)': 'Cifrato dal primo byte (porta 465)',
  'End': 'Fine',
  'Enter the email address linked to your account: a code arrives so you can pick a new one.':
    'Scrivi l’indirizzo di posta collegato al tuo account: ti arriva un codice per sceglierne una nuova.',
  'Enter to save, Esc to drop it.': 'Invio per salvare, Esc per lasciar perdere.',
  'Enter to send, Shift+Enter for a new line. Drag or paste a file to attach it.':
    'Invio per mandare, Maiusc+Invio per andare a capo. Trascina o incolla un file per allegarlo.',
  'event not found': 'evento inesistente',
  'Events': 'Eventi',
  'Events in {spazio}': 'Eventi di {spazio}',
  'Every channel, every message and every attachment goes. The people inside will find it gone from their left bar, with no warning.':
    'Spariscono tutti i canali, tutti i messaggi e tutti gli allegati. Le persone dentro se lo ritroveranno via dalla barra a sinistra, senza preavviso.',
  'Every member has it': 'Ce l’hanno tutti i membri',
  'Every message and attachment inside goes as well.':
    'Spariscono anche tutti i messaggi e gli allegati che ci sono dentro.',
  'Every Monday the week just ended is written by itself into a file inside the server’s':
    'Ogni lunedi’ la settimana appena finita viene scritta da sola in un file dentro alla cartella',
  'Every one the app can make. They follow the volume knobs in the Audio settings: at zero you hear nothing.':
    'Tutti quelli che l’applicazione puo’ fare. Seguono le manopole del volume nelle impostazioni Audio: a zero non si sente niente.',
  'Every permission, by construction': 'Tutti i permessi, per costruzione',
  'Every sound has a mouth, and you draw it. While you speak, the character blends between the mouths of the sounds closest to what it hears: no formula in between.':
    'Per ogni suono c’e’ una bocca, e la disegni tu. Parlando, il personaggio fonde fra le bocche dei suoni piu’ vicini a quello che sente: nessuna formula in mezzo.',
  'everyone already has the base role': 'il ruolo base ce l’hanno gia’ tutti',
  'everyone already sees this channel': 'questo canale lo vedono gia’ tutti',
  'Everyone gives permission for themselves, and it holds for this call. Whoever leaves takes it with them: coming back, it has to be asked again.':
    'Il permesso lo da’ ognuno per se’, e vale per questa chiamata. Chi esce se lo porta via: rientrando va richiesto.',
  'Everyone is already here.': 'Ci sono già tutti.',
  'Everyone present had agreed': 'Tutti i presenti avevano acconsentito',
  'Everyone sees you as offline, but you see and hear everything.':
    'Per tutti sei offline, ma vedi e senti tutto.',
  'Everything off, stereo, 510 kbit/s. It wants headphones.':
    'Tutto spento, stereo, 510 kbit/s. Vuole le cuffie.',
  'Exceptions': 'Eccezioni',
  'Expires in {quando}': 'Scade tra {quando}',
  'expires in {tempo} · it works once only': 'scade fra {tempo} · si usa una volta sola',
  'expires on {data}': 'scade il {data}',
  'expires on {quando}': 'scade il {quando}',
  'Eyes on «{suono}»: more closed ↔ more open':
    'Occhi sulla «{suono}»: piu’ chiusi ↔ piu’ aperti',
  'file too big': 'file troppo grande',
  'Fine': 'Va bene',
  'Fine are': 'Vanno bene',
  'First, though, you have to leave the voice room.':
    'Prima pero’ devi uscire dalla stanza vocale.',
  'Folder': 'Cartella',
  'Folder name': 'Nome della cartella',
  'folder, next to the database: it opens without PulseTalk and stays readable even when these rows are gone. The button above writes it now, if you need it sooner.':
    'del server, accanto al database: si apre senza PulseTalk e resta leggibile anche quando queste righe non ci saranno piu’. Il pulsante qui sopra lo scrive adesso, se serve prima.',
  'for {quante} people': 'per {quante} persone',
  'For {quanto} the microphone was on but nothing came out of it. It can mean you did not speak, or that the right microphone was not the one selected, or that the auto-mute threshold is too high — and that is the difference only you know.':
    'Per {quanto} il microfono era acceso ma non ne usciva niente. Puo’ voler dire che non hai parlato, oppure che il microfono giusto non era quello selezionato o che la soglia dell’automute e’ troppo alta — e questa e’ la differenza che sai solo tu.',
  'For 1 hour': 'Per 1 ora',
  'For 15 minutes': 'Per 15 minuti',
  'For 24 hours': 'Per 24 ore',
  'For 3 days': 'Per 3 giorni',
  'For 3 hours': 'Per 3 ore',
  'For 8 hours': 'Per 8 ore',
  'For an hour': 'Per un’ora',
  'For daytime, and outside calls.': 'Per il giorno, e fuori dalle chiamate.',
  'For example talk.home.net, or http://192.168.1.10:8080 on a local network.':
    'Per esempio talk.casa.it, oppure http://192.168.1.10:8080 in rete locale.',
  'For how long': 'Per quanto tempo',
  'For how many people': 'Per quante persone',
  'for one person': 'per una persona',
  'for one person only': 'per una persona sola',
  'For whom…': 'Per chi…',
  'Force the camera off': 'Forza la telecamera spenta',
  'Force the headphones muted': 'Muto forzato delle cuffie',
  'Force the microphone muted': 'Muto forzato del microfono',
  'Foreground only: hide the people': 'Solo la sovraimpressione: nascondi le persone',
  'Forever': 'Per sempre',
  'Forgive': 'Perdona',
  'Friends': 'Amici',
  'Friends — {quante} waiting': 'Amici — {quante} in attesa',
  'from {nome}': 'da {nome}',
  'from {nome} — just for you': 'da {nome} — solo per te',
  'from {nome} — unplugged, you are not receiving it':
    'da {nome} — staccata, non la stai ricevendo',
  'From 1 minute to 48 hours.': 'Da 1 minuto a 48 ore.',
  'From Spotify’s developer dashboard. Without it, the shared queue stays a list that does not play.':
    'Dal cruscotto per sviluppatori di Spotify. Senza, la coda condivisa resta una lista che non suona.',
  'from the container': 'dal container',
  'From the start': 'Da capo',
  'Full screen': 'A tutto schermo',
  'full voice': 'a voce piena',
  'Games': 'Giochi',
  'Games night': 'Serata di giochi',
  'Gamma': 'Gamma',
  'general': 'generale',
  'General': 'Generale',
  'Generate a new image': 'Genera una nuova immagine',
  'generated image invalid or too big': 'immagine generata non valida o troppo grande',
  'Generation at home': 'Generazione in casa',
  'generation cancelled or timed out': 'generazione annullata o scaduta',
  'getting the call ready…': 'preparo la chiamata…',
  'Getting the recording ready...': 'Sto preparando la registrazione…',
  'GIF': 'GIF',
  'GIF search in the message composer.': 'La ricerca delle GIF nel compositore dei messaggi.',
  'GIF search is not configured on this instance':
    'La ricerca GIF non e’ configurata su questa istanza',
  'GIF search is not configured: TALK_GIPHY_API_KEY or TALK_TENOR_API_KEY is needed':
    'La ricerca GIF non e’ configurata: serve TALK_GIPHY_API_KEY oppure TALK_TENOR_API_KEY',
  'GIF search limit used up': 'limite di ricerche GIF esaurito',
  'GIF search unavailable: whoever administers the server has to put a key in deploy/.env — TALK_GIPHY_API_KEY (free, ask GIPHY for it) or TALK_TENOR_API_KEY, if they already have one.':
    'Ricerca GIF non disponibile: chi amministra il server deve mettere una chiave in deploy/.env — TALK_GIPHY_API_KEY (gratuita, si chiede a GIPHY) oppure TALK_TENOR_API_KEY, se ne ha gia’ una.',
  'GIF via {fonte}': 'GIF via {fonte}',
  'GIPHY': 'GIPHY',
  'GIPHY does not respond ({stato})': 'GIPHY non risponde ({stato})',
  'Giphy key': 'Chiave Giphy',
  'Give consent: from here on your voice goes into the file':
    'Dai il consenso: da qui in avanti la tua voce entra nel file',
  'Give listening back': 'Ridai l’ascolto',
  'Give sharing back': 'Ridai la condivisione',
  'Give the camera back': 'Ridai la telecamera',
  'gives the role {ruolo}': 'da’ il ruolo {ruolo}',
  'Go back': 'Torna indietro',
  'Go to direct messages': 'Vai ai diretti',
  'Got an invite code?': 'Hai un codice di invito?',
  'Got it': 'Ho capito',
  'Grows upward ↔ towards the chin': 'Cresce verso l’alto ↔ verso il mento',
  'guest': 'ospite',
  'Guest — comes in and listens, does not broadcast': 'Ospite — entra e ascolta, non trasmette',
  'half voice': 'a meta’ voce',
  'Hand over': 'Passa',
  'Hand over ownership': 'Passa la proprieta’',
  'Hang up again': 'Riaggancia',
  'Hear yourself': 'Sentiti',
  'Height of «{suono}»': 'Altezza della «{suono}»',
  'here': 'qui',
  'Here a single key is enough for everyone: searches are free and the limit belongs to the server, not the person. A personal version would be one more question for every new member, with nothing in return.':
    'Qui una chiave sola basta per tutti: le ricerche sono gratuite e il limite e’ del server, non della persona. Una versione personale sarebbe una domanda in piu’ a ogni nuovo iscritto, senza niente in cambio.',
  'Here a single mailbox is the point: the messages leave from the server and must come from an address the recipient recognises as yours. A mailbox per person would mean the code to get back in comes from someone else’s address, which is exactly the shape of a scam.':
    'Qui una casella sola e’ il punto: i messaggi partono dal server e devono arrivare da un indirizzo che chi riceve riconosce come tuo. Una casella per persona vorrebbe dire che il codice per rientrare arriva dall’indirizzo di qualcun altro, che e’ esattamente la forma di una truffa.',
  'here you can only watch': 'qui puoi solo guardare',
  'Here you only record with everyone’s consent: missing {chi}.':
    'Qui si registra solo con il consenso di tutti: manca {chi}.',
  'Hide': 'Nascondi',
  'Hide servers and channels': 'Nascondi server e canali',
  'Hide this panel': 'Nascondi questo pannello',
  'High contrast': 'Contrasto elevato',
  'Higher': 'Alta',
  'Higher wins when two exceptions on the same channel contradict each other. Master sits at 90, the base role at 0.':
    'Piu’ alta vince quando due eccezioni sullo stesso canale si contraddicono. Master sta a 90, il ruolo base a 0.',
  'Highest': 'Massima',
  'Hiss «sss», twice, without saying «ess»': 'Soffia «sss», due volte, senza dire «esse»',
  'Hold «lll» with your tongue behind your upper teeth, without saying «el»':
    'Tieni «lll» con la lingua dietro i denti superiori, senza dire «elle»',
  'Home NAS': 'Il NAS di casa',
  'Hours expected in a week': 'Ore attese in una settimana',
  'Hours in voice channels': 'Ore nei canali vocali',
  'How big a sound can be': 'Quanto puo’ pesare un suono',
  'How big everything else is: panels, icons, tiles, labels. Lower it and you see more; raise it and you see better what is there.':
    'Quanto e’ grande tutto il resto: pannelli, icone, riquadri, scritte. Abbassandolo si vedono piu’ cose; alzandolo si vede meglio quel che c’e’.',
  'How big the faces are. Small sits in a corner without drawing attention; large reads out of the corner of your eye from across the room.':
    'Quanto sono grandi le facce. Piccolo sta in un angolo senza farsi notare; grande si legge con la coda dell’occhio da lontano.',
  'How big the words are. Only the words: the panels stay where they are, and the screen still holds what it held.':
    'Quanto sono grandi le parole. Solo le parole: i pannelli restano dove sono, e sullo schermo continua a starci quello che ci stava.',
  'How far back': 'Quanto indietro',
  'How far back you can go. The memory is the computer’s, not the disk’s, and it is freed when you leave the room. Changing it during a call starts again from empty: it applies to the sentences to come, not to those already said.':
    'Quanto lontano puoi tornare. La memoria e’ quella del computer, non del disco, e si libera uscendo dalla stanza. Cambiarlo mentre sei in chiamata riparte da vuoto: vale per le frasi che verranno, non per quelle gia’ dette.',
  'How it appears to the recipient. The address alone is fine, or «PulseTalk <talk@dominio.it>» to give it a name too.':
    'Come compare a chi riceve. Va bene il solo indirizzo, oppure «PulseTalk <talk@dominio.it>» per dargli anche un nome.',
  'How it looks': 'Come si vede',
  'How it reads right now': 'Come si legge adesso',
  'How it sounds': 'Come suona',
  'How loaded the colours are. At zero only brightness is left, which is what achromatopsia needs; upwards the four shades that carry meaning pull away from one another — and that is the knob that helps when the deficiency is partial and the hues do arrive, only faded.':
    'Quanto sono cariche le tinte. A zero resta la sola luminosita’, che e’ cio’ che serve all’acromatopsia; salendo, le quattro tinte che portano un significato si allontanano fra loro — ed e’ la manopola che aiuta quando la carenza e’ parziale e i colori arrivano, solo smorti.',
  'How long': 'Quanto',
  'How long a sound can last': 'Quanto puo’ durare un suono',
  'How long for': 'Per quanto',
  'How long it stays open after you let go of the key. It is not a courtesy: the key always gets released while the last word is still finishing.':
    'Quanto resta aperto dopo aver lasciato il tasto. Non e’ cortesia: il tasto lo si lascia mentre l’ultima parola sta ancora finendo, sempre.',
  'How long member invites last': 'Quanto durano gli inviti dei membri',
  'How long you have been in this call': 'Da quanto sei in questa chiamata',
  'how loud it comes out of you': 'quanto forte esce da te',
  'How many people': 'Quante persone',
  'How many people fit in a room and how much bandwidth a share takes. They are the numbers the app asks the server for on entry and adapts to by itself: changing them here does not require anyone to reinstall anything.':
    'Quanta gente sta in una stanza e quanta banda si prende una condivisione. Sono i numeri che l’applicazione chiede al server all’ingresso e a cui si adegua da sola: cambiarli qui non richiede di reinstallare niente a nessuno.',
  'How many screens **a single person** can keep open at the same time: two monitors plus the camera make three, and four — the default — leaves room for a capture card. It is not a ceiling on the room: ten people with four each are still forty streams. Whoever tries beyond the ceiling gets a no from the app, saying how many this server allows; shares already open do not close by themselves when it is lowered.':
    'Quanti schermi puo’ tenere aperti **una sola persona** nello stesso momento: due monitor piu’ la camera fanno tre, e quattro — il default — lascia posto a una scheda di acquisizione. Non e’ un tetto sulla stanza: dieci persone con quattro ciascuna restano quaranta flussi. Chi ci prova oltre il tetto riceve un no dall’applicazione, con scritto quante ne consente questo server; le condivisioni gia’ aperte non si chiudono da sole quando lo si abbassa.',
  'How many sounds a space can have in all — what Discord calls a server. It applies to each space separately, not to the whole instance: two spaces with this at 48 can have 48 each. Lowering it deletes nothing: what is already in stays, and the ceiling applies from the next addition.':
    'Quanti suoni puo’ avere in tutto uno spazio — quello che Discord chiama server. Vale per ogni spazio separatamente, non per l’istanza intera: due spazi con questo a 48 possono averne 48 ciascuno. Abbassarlo non cancella niente: chi e’ gia’ dentro resta, e il tetto vale dalla prossima aggiunta.',
  'How much room there is between one thing and the next. Compact fits more on screen, roomy lets it breathe.':
    'Quanto spazio c’e’ fra una cosa e l’altra. Compatta ne fa stare di piu’ sullo schermo, comoda lascia respirare.',
  'How much the character shakes at each volume. Drag the points: silence on the left, full voice on the right. It applies to every character you see, and changes nothing for anyone else.':
    'Quanto si scuote il personaggio a ogni volume. Trascina i punti: a sinistra il silenzio, a destra la voce piena. Vale per tutti i personaggi che vedi tu, e non cambia niente a nessun altro.',
  'How much time everyone spends in calls, added up per day, plus the personal detail of where those hours went. It is the only work setting there is now; the others, when needed, will sit here next to it.':
    'Quanto tempo ognuno passa in chiamata, sommato per giorno, piu’ il dettaglio personale di dove sono andate quelle ore. E’ l’unica impostazione di lavoro che c’e’ adesso; le altre, quando serviranno, staranno qui accanto.',
  'How open the eyes are: five points to drag':
    'Quanto sono aperti gli occhi: cinque punti da trascinare',
  'How open they are at each volume. Drag the points: silence on the left, full voice on the right. Each letter then shifts them its own way, and that gets calibrated above, one sound at a time.':
    'Quanto sono aperti a ogni volume. Trascina i punti: a sinistra il silenzio, a destra la voce piena. Ogni lettera poi li sposta del suo, e quello si tara qui sopra un suono per volta.',
  'How other people see you in the rooms.': 'Come ti vedono gli altri nelle stanze.',
  'How other people see you. Optional: without it, your username is used.':
    'Come ti vedono gli altri. Facoltativo: senza, usa il nome utente.',
  'How they come out': 'Come vengono fuori',
  'How to use it in OBS': 'Come si usa in OBS',
  'How writing works here': 'Come si scrive qui',
  'Hum «mmm» with closed lips, twice, without saying «em»':
    'Fai «mmm» a labbra chiuse, due volte, senza dire «emme»',
  'I agree': 'Acconsento',
  'I already authorised it: check again': 'Ho gia’ autorizzato: ricontrolla',
  'I am coming': 'Ci sono',
  'I cannot build the YouTube player.': 'Non riesco a costruire il player di YouTube.',
  'I cannot find this person': 'non trovo questa persona',
  'I cannot load the YouTube player. It needs an internet connection: the video is downloaded by your computer, not by the server.':
    'Non riesco a caricare il player di YouTube. Serve una connessione a internet: il video lo scarica il tuo computer, non il server.',
  'I cannot open it:': 'Non riesco ad aprirla:',
  'I cannot open the conversation.': 'Non riesco ad aprire la conversazione.',
  'I cannot open the microphone:': 'Non riesco ad aprire il microfono:',
  'I cannot reach {dove}. Check the address, or whether the server is on.':
    'Non riesco a raggiungere {dove}. Controlla l’indirizzo, o se il server e’ acceso.',
  'I cannot reach the server.': 'Non riesco a raggiungere il server.',
  'I cannot read the sounds': 'non riesco a leggere i suoni',
  'I cannot remove this sound': 'non riesco a togliere questo suono',
  'I cannot rename this sound': 'non riesco a rinominare questo suono',
  'I could not change the quality: {errore}': 'Non sono riuscito a cambiare la qualita’: {errore}',
  'I could not check:': 'Non sono riuscito a controllare:',
  'I could not check.': 'Non sono riuscito a controllare.',
  'I could not get in, and I cannot say why.':
    'Non sono riuscito a entrare, e non so dire perche’.',
  'I could not prepare the audio for the share.':
    'Non sono riuscito a preparare l’audio della condivisione.',
  'I could not read that image.': 'Non sono riuscito a leggere quell’immagine.',
  'I could not send it: {errore}': 'non sono riuscito a spedire: {errore}',
  'I could not switch microphone: {errore}': 'Non sono riuscito a cambiare microfono: {errore}',
  'I could not switch source: {errore}': 'Non sono riuscito a cambiare sorgente: {errore}',
  'I did not pick up enough clean sound. Wait for «Listening», then repeat the sound twice for about a second; move closer to the microphone if your voice is faint.':
    'Non ho raccolto abbastanza suono pulito. Aspetta «Sto ascoltando», poi ripeti il suono due volte per circa un secondo; avvicinati al microfono se la voce è debole.',
  'I do not recognise this YouTube address.': 'Non riconosco questo indirizzo di YouTube.',
  'I expected a «settings» object': 'mi aspettavo un oggetto «impostazioni»',
  'I forgot my password': 'Ho dimenticato la password',
  'I found no colours in it. It needs groups of six hex digits — that is how coolors writes them, both in the address and when you copy them.':
    'Non ci ho trovato nessun colore. Servono gruppi di sei cifre esadecimali — e’ cosi’ che li scrive coolors, sia nell’indirizzo sia quando li si copia.',
  'I have a code from another device': 'Ho un codice da un altro dispositivo',
  'I kept their first {secondi} seconds.': 'ne ho tenuto i primi {secondi} secondi.',
  'I refuse': 'Rifiuto',
  'I sent you a code.': 'Ti ho mandato un codice.',
  'I shortened them.': 'li ho accorciati.',
  'I’m in «{canale}» on PulseTalk: coming?': 'Sono in «{canale}» su PulseTalk: vieni?',
  'Icon': 'Icona',
  'Identity': 'Identita’',
  'Idle': 'Inattivo',
  'If {indirizzo} is linked to an account, the code is on its way. It is valid for a quarter of an hour.':
    'Se {indirizzo} e’ collegato a un account, il codice e’ partito. Vale un quarto d’ora.',
  'If you unplugged the monitor it was on, it moves itself back onto one that is there.':
    'Se hai staccato il monitor su cui stava, si riporta da solo dentro a quello che c’e’.',
  'Image found on the web': 'Immagine trovata sul web',
  'Image found on the web · Unsplash': 'Immagine trovata sul web · Unsplash',
  'image generation not configured': 'generazione immagini non configurata',
  'image generation not configured{motivo}': 'generazione immagini non configurata{motivo}',
  'image generation quota used up': 'quota di generazione immagini esaurita',
  'Image model': 'Modello per le immagini',
  'image provider unreachable': 'provider immagini non raggiungibile',
  'image search limit used up': 'limite ricerca immagini esaurito',
  'image search not configured': 'ricerca immagini non configurata',
  'Images': 'Immagini',
  'Images found on the web · source and author will be included in the message.':
    'Immagini trovate sul web · fonte e autore saranno inclusi nel messaggio.',
  'Images that already exist, searched by word.': 'Immagini che esistono gia’, cercate per parola.',
  'Images that do not exist yet, made by a machine on your network instead of by OpenAI.':
    'Immagini che non esistono ancora, fatte da una macchina della tua rete invece che da OpenAI.',
  'in {canale}': 'in {canale}',
  'In {canale}': 'In {canale}',
  'In {spazio}. Whoever sees it can say whether they will be there.':
    'In {spazio}. Chi lo vede puo’ dire se ci sara’.',
  'in #{canale}': 'in #{canale}',
  'in a lower voice, without whispering': 'a voce più bassa, senza sussurrare',
  'in a slightly higher voice, without shouting': 'a voce un po’ più alta, senza gridare',
  'In messages, a link is recognised by its colour. Whoever cannot tell that colour from the text around it has no other sign: this gives them one.':
    'Nei messaggi, un link si riconosce dal colore. Chi quel colore non lo separa dal testo intorno non ha nessun altro segno: questo glielo da’.',
  'In OBS: Sources → + → Browser, and paste the address copied above.':
    'In OBS: Sorgenti → + → Browser, e incolla l’indirizzo copiato qui sopra.',
  'in progress': 'in corso',
  'in sync': 'in pari',
  "In the browser there is no overlay: a page cannot draw over other programs' windows. These settings are for the installed application.":
    'Nel browser l’overlay non c’e’: una pagina non puo’ disegnare sopra alle finestre degli altri programmi. Queste impostazioni valgono per l’applicazione installata.',
  'In the browser, Chrome decides what to show, a moment after you press Share. System audio is only there if you tick it in its window, and on Windows only when sharing a whole screen.':
    'Nel browser la scelta di cosa mostrare la fa Chrome, un istante dopo aver premuto Condividi. L’audio di sistema c’e’ solo se lo spunti nella sua finestra, e su Windows solo condividendo uno schermo intero.',
  'In the space, but not here': 'Nello spazio, ma non qui',
  'in this space events are created by whoever manages them':
    'in questo spazio gli eventi li crea chi li gestisce',
  'in this space only whoever administers it makes invites':
    'in questo spazio gli inviti li fa solo chi lo amministra',
  'in your normal voice': 'a voce normale',
  'Incomplete or invalid update constraint.': 'Vincolo di aggiornamento incompleto o non valido.',
  'Input': 'Entrata',
  'Input volume': 'Volume in entrata',
  'Inside': 'Dentro',
  'Installing the update': 'Sto installando l’aggiornamento',
  'Instead of the camera': 'Al posto della camera',
  'Interface size': 'Dimensione dell’interfaccia',
  'internal error': 'errore interno',
  'invalid audio segment': 'segmento audio non valido',
  'invalid client version': 'versione client non valida',
  'invalid code': 'codice non valido',
  'invalid colour': 'colore non valido',
  'invalid email address': 'indirizzo di posta non valido',
  'invalid identity': 'identita’ non valida',
  'invalid image': 'immagine non valida',
  'invalid internal attachment': 'allegato interno non valido',
  'invalid reference': 'riferimento non valido',
  'invalid signature': 'firma non valida',
  'Invalid update constraint.': 'Vincolo di aggiornamento non valido.',
  'invalid URL': 'URL non valido',
  'invalid username or password': 'nome utente o password non validi',
  'invalid version: "{versione}"': 'versione non valida: "{versione}"',
  'Invisible': 'Invisibile',
  'Invite': 'Invita',
  'Invite {nome}': 'Invita {nome}',
  'Invite code': 'Codice di invito',
  'Invite friends into the call': 'Invita degli amici in chiamata',
  'invite not found': 'invito inesistente',
  'Invite people': 'Invita persone',
  'Invite some friends': 'Invita degli amici',
  'Invite to «{canale}»': 'Invita in «{canale}»',
  'invited': 'invitato',
  'Invites': 'Inviti',
  'Invites still valid': 'Inviti ancora validi',
  'is calling you': 'ti sta chiamando',
  'is getting a broadcast ready and asks to put a window on you inside it. What goes in is whatever you are showing right now: your camera if you have it on, otherwise your picture or your character.':
    'sta preparando una trasmissione e chiede di poterci mettere dentro una finestra su di te. Ci finisce quello che stai mostrando adesso: la telecamera se ce l’hai accesa, altrimenti la tua immagine o il tuo personaggio.',
  'is not an audio file': 'non e’ un file audio',
  'is transcribing': 'sta trascrivendo',
  'It appears at the bottom of the category you pick.':
    'Nasce in fondo alla categoria che scegli.',
  'It appears when you minimise the window while in a voice channel, and goes away as soon as you come back. Drag it wherever you like and it stays there.':
    'Compare quando riduci a icona la finestra e sei in un canale vocale, e sparisce appena torni. Si trascina dove vuoi, e ci resta.',
  'It applies to everyone together, and multiplies with each person’s volume. It stops at 100%: an audio element does not accept more, and going higher would mean passing every voice through an AudioContext — with Chrome’s echo starting to come back.':
    'Vale per tutti insieme, e si moltiplica con i volumi delle singole persone. Si ferma a 100%: un elemento audio non accetta di piu’, e per alzare oltre bisognerebbe far passare ogni voce dentro a un AudioContext — con l’eco di Chrome che comincia a tornare indietro.',
  'It can also be changed on the fly, every time you share.':
    'Si puo’ cambiare anche al volo, ogni volta che si condivide.',
  'It closes whenever you like, from its own tile.': 'Si chiude quando vuoi, dal suo riquadro.',
  'It counts the time you are inside a voice channel or a call, microphone off included: it is presence, not speech. Admins see the weekly total too; which channels you spent it in and how your microphone was set, they do not — that part is yours alone, written on the server in an encrypted file.':
    'Conta il tempo in cui sei dentro a un canale vocale o in una chiamata, anche a microfono spento: e’ presenza, non parlato. Il totale della settimana lo vede anche chi amministra; in quali canali l’hai passato e com’era messo il microfono no, quello e’ solo tuo — sul server e’ scritto in un file cifrato.',
  'it did not work': 'non ha funzionato',
  'It disappears for everyone, including those who said they were coming.':
    'Sparisce per tutti, compresi quelli che avevano detto di esserci.',
  'It disappears from the left bar and you will not see its channels any more. Getting back in will need an invite — unless the server is open to anyone with an account here.':
    'Sparisce dalla barra a sinistra e non vedrai piu’ i suoi canali. Per rientrare servira’ un invito — a meno che il server non sia aperto a chiunque abbia un account qui.',
  'It disappears from the list and its sign-in is forgotten on this device. Your account over there stays: to come back, just enter the address and password again, no new invite needed.':
    'Sparisce dall’elenco e il suo accesso viene dimenticato su questo apparecchio. Il tuo account di la’ resta: per tornarci basta rimettere l’indirizzo e la password, senza nessun invito nuovo.',
  'It holds for this call and expires on its own. Leave here and the permission ends.':
    'Vale per questa chiamata e scade da sola. Uscendo di qui il permesso finisce.',
  'It holds for this once only.': 'Vale per questa volta sola.',
  'It installs by itself on restart: no screen to read, no confirmation to give.':
    'Si installa da sola al riavvio: nessuna schermata da leggere, nessuna conferma da dare.',
  'It installs by restarting, and the restart ends the call: leave the voice room and this button lights up.':
    'Si installa riavviando, e il riavvio chiude la chiamata: esci dalla stanza vocale e questo pulsante si accende.',
  'It is for searching images, not generating them.': 'Serve a cercare immagini, non a generarle.',
  'It is good for two things: getting back in if you forget your password, and -- only if you switch it on -- knowing when somebody joins a voice channel while you are away. Nobody else sees it.':
    'Serve a due cose: rientrare se dimentichi la password, e — solo se lo accendi tu — sapere quando qualcuno entra in un canale vocale mentre non sei collegato. Non lo vede nessun altro.',
  'It is not a filter that mimics colour blindness: it is a palette chosen to stay distinguishable. With achromatopsia colour does not arrive at all, and the only thing that helps is brightness — together with the high contrast above.':
    'Non e’ un filtro che imita il daltonismo: e’ una tavolozza scelta perche’ resti distinguibile. Con l’acromatopsia il colore non arriva affatto, e l’unica cosa che aiuta e’ la luminosita’ — insieme al contrasto elevato qui sopra.',
  'it is not your call': 'non e’ la tua chiamata',
  'It is the page zoom, the same as Ctrl and the wheel: the engine underneath does it, so nothing escapes it. There is no preview box here because the box would be the whole window — move the slider and you watch it change.':
    'E’ lo zoom della pagina, lo stesso di Ctrl e rotellina: lo fa il motore sotto a tutto, quindi non gli sfugge niente. Qui non c’e’ nessun riquadro di prova perche’ il riquadro sarebbe tutta la finestra — muovi il cursore e la vedi cambiare.',
  'It is taking longer than usual, but nothing is stuck: PulseTalk is still trying.':
    'Ci sta mettendo più del solito, ma non si è bloccato niente: PulseTalk ci sta ancora provando.',
  'It is used to confirm the address of whoever adds it to their account, and to recover a forgotten password. Without it, those two things stay off and whoever forgets their password asks an admin.':
    'Serve per confermare l’indirizzo di chi lo aggiunge al proprio account, e per rimettere in piedi una password dimenticata. Senza, quelle due cose restano spente e chi si dimentica la password la chiede a un admin.',
  'It is using the default one.': 'Sta usando quella di serie.',
  'It is what makes the music play on your computer. Without it you stay in the session and see the queue: nothing simply starts from here.':
    'Serve a far suonare la musica sul tuo computer. Senza, resti nella sessione e vedi la coda: semplicemente non parte niente da qui.',
  'It lasts as long as you say, then goes back online on its own. Idle is not here because you do not choose it: the app sets it after ten minutes without speaking.':
    'Dura quanto gli dici, e poi torna online da solo. Inattivo non c’e’ perche’ non si sceglie: lo mette l’applicazione dopo dieci minuti senza parlare.',
  'It lives here and not in the app: a secret inside a program installed on twenty computers is no longer a secret.':
    'Sta qui e non nell’applicazione: un segreto dentro a un programma installato su venti computer non e’ piu’ un segreto.',
  'It matters because this address is the way back in.':
    'Serve perche’ questo indirizzo e’ la strada per rientrare.',
  'It must match character for character the one written in Spotify’s dashboard: they are the ones comparing it.':
    'Deve combaciare carattere per carattere con quello scritto nel cruscotto di Spotify: e’ loro che lo confrontano.',
  'It only arrives if you are not connected at that moment, and at most one every half hour: it is there to let you know they are around, not to narrate the evening.':
    'Arriva solo se in quel momento non sei collegato, e al massimo una ogni mezz’ora: serve a farti sapere che ci sono, non a raccontarti la serata.',
  'It only changes how you see your webcam on this device. The others always receive the original track.':
    'Cambia soltanto come vedi la tua webcam su questo dispositivo. Gli altri ricevono sempre la traccia originale.',
  'It only serves to say «three to go»: it blocks nothing and warns nobody. Monday to Saturday; Sunday does not count and the week starts again.':
    'Serve solo a dire «ne mancano tre»: non blocca niente e non avvisa nessuno. Da lunedi’ a sabato; la domenica non si conta e la settimana ricomincia.',
  'It starts out private, with two channels — one text, one voice — so you can begin right away. Only you can see it until you invite someone.':
    'Nasce privato e con due canali — uno di testo e uno vocale — cosi’ si puo’ cominciare subito. Lo vedi solo tu finche’ non inviti qualcuno.',
  'It stays on the server, which is what calls the model. Nobody else can use it, and it never comes back readable -- not even to you.':
    'Resta sul server, che e’ chi chiama il modello. Nessun altro la puo’ usare, e non torna piu’ indietro leggibile — nemmeno a te.',
  'It turns on Auto Writer. On OpenAI today it is «gpt-transcribe»; «whisper-1» is still valid.':
    'Accende Auto Writer. Su OpenAI oggi e’ «gpt-transcribe»; «whisper-1» resta valido.',
  'It turns on the AI in the chats and Auto Writer’s "Summarise conversation" button. They are the same capability: without it, transcription works but the summary does not.':
    'Accende l’AI nelle chat e il pulsante "Riassumi conversazione" di Auto Writer. Sono la stessa capacita’: senza questo, la trascrizione funziona ma il riassunto no.',
  'It turns what is said in here into text. Asking for activation puts the request in front of everyone present: each decides for themselves, whoever accepts is transcribed and whoever refuses is not. No audio goes anywhere without a yes.':
    'Trasforma in testo quello che si dice qui dentro. Chiedendo l’attivazione la richiesta compare a tutti i presenti: ognuno decide per sé, chi accetta viene trascritto e chi rifiuta no. Nessun audio parte senza un sì.',
  'It works even with the app behind other windows.':
    'Funziona anche con l’app dietro ad altre finestre.',
  'It works with the PulseTalk window in front. With the app behind other windows you still have the global mute shortcut, which the system does hear from anywhere.':
    'Funziona con la finestra di PulseTalk davanti. Con l’app dietro ad altre finestre resta la scorciatoia globale del muto, che quella si’ il sistema la sente ovunque.',
  'Jane Smith': 'Marco Rossi',
  'Join': 'Entra',
  'Join the channel': 'Entra nel canale',
  'Join them': 'Entra con loro',
  'Joining the call…': 'Entro in chiamata…',
  'joining…': 'entro…',
  'Join with the microphone on': 'Entra con il microfono acceso',
  'Jump to the bottom': 'Scendi in fondo',
  'just a moment…': 'un istante…',
  'Just for you: it is the label shown here and in the bar.':
    'Solo per te: e’ l’etichetta che compare qui e nella barra.',
  'Keep the last few seconds of voice in memory': 'Tieni in memoria gli ultimi secondi di voce',
  'Key': 'Chiave',
  'Keyboard key': 'Tasto',
  'Kick': 'Caccia',
  'Kick {nome}?': 'Cacci {nome}?',
  'Kick from the channel': 'Espelli dal canale',
  'Language': 'Lingua',
  'last used {quando}': 'ultimo uso {quando}',
  'Latency not measured yet': 'Latenza non ancora misurata',
  'Layout': 'Disposizione',
  'Leave': 'Abbandona',
  'Leave «Control audio via OBS» ticked only if you want the voice from here. By default the window is silent, because whoever streams the call’s voice almost always has it from somewhere else already, and hearing it twice echoes. To have it, add':
    'Lascia spuntato «Controlla l’audio tramite OBS» solo se vuoi la voce da qui. Di serie la finestra e’ muta, perche’ chi trasmette la voce della chiamata ce l’ha quasi sempre gia’ da un’altra parte e sentirla due volte fa eco. Per averla, aggiungi',
  'Leave {canale}?': 'Lasci {canale}?',
  'Leave {nome}?': 'Abbandoni {nome}?',
  'Leave full screen': 'Esci da schermo intero',
  'Leave it': 'Lascia stare',
  'Leave it empty for OpenAI. Point it elsewhere for a compatible service, at home or not: it is the same address for chat, transcription and images.':
    'Lascialo vuoto per OpenAI. Puntalo altrove per un servizio compatibile, in casa o no: e’ lo stesso indirizzo per chat, trascrizione e immagini.',
  'Leave the call': 'Esci dalla chiamata',
  'Leave the call to install': 'Esci dalla chiamata per installare',
  'Leave the server': 'Abbandona il server',
  'Leave the voice channel': 'Esci dal canale vocale',
  'Leave this channel': 'Esci da questo canale',
  'Leave unchanged': 'Non cambiare',
  'Left Alt': 'Alt sinistro',
  'Left Ctrl': 'Ctrl sinistro',
  'Left Shift': 'Shift sinistro',
  'Left Windows': 'Windows sinistro',
  'Let everyone bring their own key': 'Lascia che ognuno porti la propria chiave',
  'Let the level above decide': 'Lascia decidere sopra',
  'Let’s talk': 'Parliamo',
  'Lets the model search the web when it answers in the chats. It only exists inside the Responses API: with /chat/completions there is nothing to turn on.':
    'Lascia cercare sul web al modello, quando risponde nelle chat. Esiste solo dentro all’API Responses: con /chat/completions non c’e’ niente da accendere.',
  'Letter {lettera} of {lettere}, take {presa} of {prese}. Wait for «Listening», then say only the sound shown. For F, M and L do not add vowels.':
    'Lettera {lettera} di {lettere}, presa {presa} di {prese}. Aspetta «Sto ascoltando», poi pronuncia soltanto il suono indicato. Per F, M e L non aggiungere vocali.',
  'level': 'in pari',
  'Level and auto-mute': 'Livello e automute',
  'Light': 'Chiaro',
  'Light background': 'Fondo chiaro',
  'Lightest': 'Leggera',
  'Listen to {nome} again': 'Torna ad ascoltare {nome}',
  'Listen together': 'Ascolta insieme',
  'listening': 'ascolto',
  'Listening taken away by {chi}: you do not hear the room.':
    'Ascolto tolto da {chi}: non senti la stanza.',
  'Listening taken away: you do not hear the room.': 'Ascolto tolto: non senti la stanza.',
  'Listening together, from two different places: everyone’s Spotify account, or a folder on your NAS. They do not exclude each other — you can keep both and let people choose, or offer just one.':
    'Ascoltare insieme, da due parti diverse: l’account Spotify di ognuno, oppure una cartella sul tuo NAS. Non si escludono — puoi tenerle tutte e due e lasciare scegliere, oppure offrirne una sola.',
  'Listening: output device and volume': 'Ascolto: dispositivo e volume in uscita',
  'Listening...': 'Sto ascoltando…',
  'Load link previews automatically': 'Carica automaticamente le anteprime dei link',
  'loading the earlier ones…': 'carico quelli prima…',
  'loading the video...': 'carico il video…',
  'Loading your spaces…': 'Carico i tuoi spazi…',
  'loading…': 'carico…',
  'Log the hours spent in voice channels': 'Registra le ore passate nei canali vocali',
  'Long files are cut to their first {secondi} seconds.':
    'I file lunghi li taglio ai primi {secondi} secondi.',
  'looking at what is open…': 'guardo cosa c’e’ aperto…',
  'looking…': 'guardo…',
  'lost': 'perso',
  'Lowercase, no spaces.': 'Minuscolo, senza spazi.',
  'Lowercase, no spaces. It is the one you will sign in with from now on.':
    'Minuscolo, senza spazi. E’ quello con cui entrerai qui d’ora in poi.',
  'Mail': 'Posta',
  'mail is not configured on this server': 'su questo server la posta non e’ configurata',
  'Mail server': 'Server di posta',
  'Make another one': 'Fanne un altro',
  'Make one with the + in the left column: it starts private, and only you see it until you invite someone.':
    'Creane uno con il + nella colonna a sinistra: nasce privato, e lo vedi solo tu finche’ non inviti qualcuno.',
  'Mark as already read': 'Segna come gia’ letto',
  'Match quality to the tile size': 'Adatta la qualita’ alla dimensione del riquadro',
  'Maximum bitrate of a share': 'Bitrate massimo di una condivisione',
  'Maybe': 'Forse',
  'member': 'membro',
  'Member — voice, camera and screen': 'Membro — voce, camera e schermo',
  'Member invites work once only': 'Gli inviti dei membri valgono una volta sola',
  'Members ({quanti})': 'Membri ({quanti})',
  'Members can invite': 'I membri possono invitare',
  'message not found': 'messaggio inesistente',
  'message removed': 'messaggio rimosso',
  'microphone': 'microfono',
  'Microphone': 'Microfono',
  'Microphone muted by {chi}.': 'Microfono muto da {chi}.',
  'Microphone muted.': 'Microfono muto.',
  'microphone off': 'microfono spento',
  'Microphone off': 'Microfono spento',
  'Microphone on': 'Microfono acceso',
  'Microphone: device and input volume': 'Microfono: dispositivo e volume in entrata',
  'Mirror my video preview': 'Specchia la mia anteprima video',
  'missing': 'ne mancano',
  'Models': 'Modelli',
  'Moderate this room': 'Modera questa stanza',
  'Moderation': 'Moderazione',
  'Moderators': 'Moderatori',
  'modified': 'modificato',
  'mono': 'mono',
  'More air between things.': 'Piu’ aria fra le cose.',
  'more bytes than expected': 'piu’ byte del previsto',
  'More on screen.': 'Piu’ roba a schermo.',
  'More settings': 'Altre impostazioni',
  'more than {mb} MB: too much to read': 'piu’ di {mb} MB: troppo da leggere',
  'Most people shown': 'Utenti massimi mostrati',
  'Move': 'Spostati',
  'Move {cosa} down': 'Sposta {cosa} in giu’',
  'Move {cosa} up': 'Sposta {cosa} in su',
  'Move the video -- for everyone': 'Sposta il video — per tutti',
  'Music': 'Musica',
  'Music folder': 'Cartella della musica',
  'Mute {nome}': 'Zittisci {nome}',
  'Mute me': 'Mutami',
  'Mute notifications': 'Silenzia le notifiche',
  'Mute the microphone': 'Zittisci il microfono',
  'Mute them': 'Mettilo muto',
  'Mute, camera, sharing, people coming and going. What other people do sounds an octave lower and at half volume: your own action confirms, theirs notifies.':
    'Muto, camera, condivisione, chi entra e chi esce. Quello che fanno gli altri suona un’ottava sotto e a meta’ volume: la tua azione conferma, la loro avvisa.',
  'Mute: {nome}': 'Zittisci: {nome}',
  'Muted': 'Muto',
  'Muted until {ora}': 'Silenziato fino alle {ora}',
  'Muted until you turn it back on': 'Silenziato finche’ non lo riattivi',
  'My AI': 'La mia AI',
  'My AI key': 'La mia chiave AI',
  'My hours': 'Le mie ore',
  'Name': 'Nome',
  'neither speaks nor hears': 'non parla e non sente',
  'Neither speaks nor hears': 'Non parla e non sente',
  'Neutral greys, no tint. It does not pull at the colours of shared screens.':
    'Grigi neutri, senza tinta. Non tira i colori degli schermi condivisi.',
  'Never': 'Mai',
  'never expires': 'non scade',
  'Never expires': 'A vita',
  'Never mind': 'Lascia perdere',
  'New category': 'Nuova categoria',
  'New channel': 'Nuovo canale',
  'New event': 'Nuovo evento',
  'New invite': 'Nuovo invito',
  'New password': 'Nuova password',
  'New role': 'Nuovo ruolo',
  'New space': 'Nuovo spazio',
  'New text channel': 'Nuovo canale di testo',
  'New voice channel': 'Nuovo canale vocale',
  'Next': 'Prossimo',
  'Next week': 'Settimana dopo',
  'no active Auto Writer request': 'nessuna richiesta Auto Writer attiva',
  'No active Spotify device: open Spotify and start something, then try again.':
    'Nessun dispositivo Spotify attivo: apri Spotify e fai partire qualcosa, poi riprova.',
  'No answer.': 'Nessuna risposta.',
  'No camera or capture card connected. Capture cards and webcams show up here, so you can show a console or an external camera as if it were a screen.':
    'Nessuna camera o scheda di acquisizione collegata. Qui compaiono le schede di cattura e le webcam, per mostrare una console o una fotocamera esterna come fosse uno schermo.',
  'no category': 'senza categoria',
  'No category': 'Senza categoria',
  'No channel': 'Nessun canale',
  'no chat model configured': 'nessun modello di chat configurato',
  'No chat model configured: the summary goes through it.':
    'Nessun modello di chat configurato: il riassunto passa da li’.',
  'No conversation open.': 'Nessuna conversazione aperta.',
  'No conversations.': 'Nessuna conversazione.',
  'no cover': 'nessuna copertina',
  'No exceptions: what the roles say is what holds.':
    'Nessuna eccezione: vale quello che dicono i ruoli.',
  'no filter': 'nessun filtro',
  'No hue arrives at all. The four become four widely spaced brightnesses, on the opposite side from the background.':
    'Nessuna tinta arriva. Le quattro diventano quattro luminosita’ ben distanti, sul lato opposto a quella del fondo.',
  'No key configured: neither yours nor the server’s.':
    'Nessuna chiave configurata: ne’ la tua ne’ quella del server.',
  'no language with that name': 'nessuna lingua con quel nome',
  'No limit': 'Senza limite',
  'no music folder configured on this server':
    'nessuna cartella della musica configurata su questo server',
  'No need to drag: the arrows move things one place.':
    'Trascina non serve: le frecce spostano di un posto.',
  'No open invites.': 'Nessun invito aperto.',
  'No open window to share.': 'Nessuna finestra aperta da condividere.',
  'no provider': 'nessun provider',
  'No requests sent.': 'Nessuna richiesta mandata.',
  'No requests waiting.': 'Nessuna richiesta in attesa.',
  'No room for more sounds': 'Non ci stanno altri suoni',
  'No room for more sounds: remove one to make space':
    'Non ci stanno altri suoni: togline uno per farne posto',
  'No speech recognition model is configured on this server, so there is nothing to switch on. It gets set up from the NAS, with the TALK_AI_API_KEY and TALK_AI_STT_MODEL variables on the PulseTalk container.':
    'Su questo server non è configurato nessun modello di riconoscimento vocale, quindi non c’è niente da attivare. Si accende dal NAS, con le variabili TALK_AI_API_KEY e TALK_AI_STT_MODEL sul container di PulseTalk.',
  'no transcription model configured': 'nessun modello di trascrizione configurato',
  'Nobody answers at that address. Check that it is spelled right — and that you are on the right network, if it is a local address.':
    "Non risponde nessuno a quell'indirizzo. Controlla che sia scritto giusto — e che tu sia sulla rete giusta, se e' un indirizzo locale.",
  'Nobody came in this week.': 'In questa settimana non e’ entrato nessuno.',
  'Nobody else uses your key. For whoever does not connect one the AI is off — and their panel tells them so, instead of pretending nothing is wrong.':
    'La tua chiave non la usa nessun altro. Per chi non ne collega una l’AI e’ spenta — e il suo pannello glielo dice, invece di far finta di niente.',
  'Nobody has recorded in here yet.': 'Qui dentro non ha ancora registrato nessuno.',
  'Nobody is left without AI: your key acts as a safety net, and whoever connects their own stops using it.':
    'Nessuno resta senza AI: la tua chiave fa da rete, e chi collega la propria smette di consumarla.',
  'Nobody relays the video: everyone downloads it themselves, on their own line and at their own quality. PulseTalk only holds the point you are all at — play, pause and skips reach everyone.':
    'Il video non viene ritrasmesso da nessuno: ognuno lo scarica per conto suo, con la propria linea e la propria qualita’. PulseTalk tiene solo il punto in cui siete — play, pausa e salti arrivano a tutti.',
  'nobody worked that week': 'in quella settimana non ha lavorato nessuno',
  'Nobody yet.': 'Ancora nessuno.',
  'Nobody, for now.': 'Nessuno, per adesso.',
  'Nobody.': 'Nessuno.',
  'noise suppressed': 'rumore soppresso',
  'non-Premium account': 'account non Premium',
  'None': 'Nessuno',
  'Normal': 'Normale',
  'not available': 'non disponibile',
  'Not fine': 'Non va',
  'Not the right server?': 'Non e’ questo il server?',
  'not translated yet': 'non ancora tradotta',
  'Nothing': 'Niente',
  'nothing configured': 'niente configurato',
  'Nothing contains those words.': 'Niente che contenga quelle parole.',
  'Nothing in here means: the level above decides.':
    'Niente qui dentro vuol dire: decide il livello di sopra.',
  'Nothing in here yet.': 'Ancora niente qui dentro.',
  'Nothing is scheduled yet.': 'Non c’e’ ancora niente in programma.',
  'Nothing playing.': 'Niente in riproduzione.',
  'nothing yet': 'niente ancora',
  'Nothing.': 'Niente.',
  'Notifications stay quiet.': 'Le notifiche restano zitte.',
  'Notifications, other programs and the voices in this call stay out of it.':
    'Le notifiche, gli altri programmi e le voci di questa chiamata restano fuori.',
  'now:': 'adesso:',
  'Numpad {tasto}': 'Tastierino {tasto}',
  'of {ore}h expected': 'su {ore}h attese',
  'Off': 'Spenta',
  'Off, invites are made only by whoever administers. The «Create invites» permission is needed either way: this switch narrows it, it does not replace it.':
    'Spento, gli inviti li genera solo chi amministra. Il permesso «Crea inviti» resta necessario in entrambi i casi: questo interruttore lo restringe, non lo sostituisce.',
  'Off, only whoever manages events can create them.':
    'Spento, gli eventi li crea solo chi li gestisce.',
  'Off, what you receive stays at the quality the sender puts out, even in a small tile. On, you save bandwidth and text in a corner becomes unreadable — which is exactly what Discord does. It takes effect in the next room.':
    'Spento, quello che ricevi resta alla qualita’ che manda chi trasmette, anche in un riquadro piccolo. Acceso, si risparmia banda e il testo in un angolo diventa illeggibile — che e’ esattamente quello che fa Discord. Ha effetto alla prossima stanza.',
  'Off, you ask nobody anything and nobody asks you. Switch it on only if you broadcast.':
    'Spenta, non chiedi niente a nessuno e nessuno chiede niente a te. Accendila solo se trasmetti.',
  'Offline': 'Offline',
  'on': 'su',
  'On': 'Accesa',
  'On a device where you are already signed in, open':
    'Su un dispositivo dove sei gia’ dentro apri',
  'On a wide screen the strip at the side leaves all the height to what you are watching. Inside the room you can also drag one tile onto another to swap them.':
    'Su uno schermo largo la striscia di lato lascia tutta l’altezza a quello che stai guardando. Dentro alla stanza puoi anche trascinare un riquadro sopra a un altro per scambiarli di posto.',
  'On only for port 465, where the channel is encrypted from the start. On 587 leave it off: the switch to TLS happens anyway, a moment later, and turning it on here would make the connection fail.':
    'Acceso solo per la porta 465, dove il canale e’ cifrato da subito. Sulla 587 lascialo spento: il passaggio a TLS avviene lo stesso, un momento dopo, e accenderlo qui farebbe fallire il collegamento.',
  'on the left': 'a sinistra',
  'On the other device open PulseTalk, choose the same server and use':
    'Sull’altro dispositivo apri PulseTalk, scegli lo stesso server e usa',
  'on the right': 'a destra',
  'on the server': 'sul server',
  'On the way out, this session is closed on the server and the token forgotten here. To come back your username and password are enough — no new code.':
    'Uscendo, questa sessione viene chiusa sul server e il token dimenticato qui. Per rientrare bastano il tuo nome utente e la tua password — nessun codice nuovo.',
  'On this server': 'Su questo server',
  'On this server everyone brings their own AI: connect your key from the settings, Account section.':
    'Su questo server l’AI la porta ognuno per se’: collega la tua chiave dalle impostazioni, sezione Account.',
  'On this server everyone brings their own AI: without yours, it stays off for you.':
    'Su questo server l’AI la porta ognuno per se’: senza la tua, per te resta spenta.',
  'On this server the administrator sets it.': 'Su questo server la mette l’amministratore.',
  'On this server the button board is set by whoever administers it. You press it.':
    'Su questo server la pulsantiera la mette chi amministra il server. Tu la premi.',
  'On this server the hours log is not switched on: nobody is counting how long you spend in voice channels, and there is nothing to see here. An admin switches it on, from the server settings.':
    'Su questo server il registro delle ore non e’ acceso: nessuno sta contando quanto tempo passi nei canali vocali, e qui non c’e’ niente da vedere. Lo accende chi amministra, dalle impostazioni del server.',
  'on this server the soundboard is set up by whoever administers the server':
    'su questo server la pulsantiera la mette chi amministra il server',
  'On this server you can use your own. Without one, you fall back on the house key.':
    'Su questo server puoi usare la tua. Senza, ricadi su quella di casa.',
  'On, the microphone starts closed and opens while you hold the key down. Off, it stays as you leave it.':
    'Acceso, il microfono parte chiuso e si apre finche’ tieni premuto il tasto. Spento, resta come lo lasci.',
  'On, the server notes every minute who is in a voice channel and adds it to the day’s total. Everyone sees their own in «My hours», which without this switch does not even appear; you see everyone’s totals. The detail - which channel, and whether the microphone was off or picking up nothing - only the person concerned sees: on disk it sits in an encrypted file next to the totals, and it is read back with `pulse-talk ore-dettaglio`. Off, nothing is written and the rows already written stay where they are.':
    'Acceso, il server segna ogni minuto chi e’ in un canale vocale e lo somma al totale del giorno. Ognuno vede i propri in «Le mie ore», che senza questo interruttore non compare nemmeno; tu vedi i totali di tutti. Il dettaglio - in quale canale, e se il microfono era spento o non raccoglieva niente - lo vede solo l’interessato: sul disco sta in un file cifrato accanto ai totali, e si rilegge con `pulse-talk ore-dettaglio`. Spento, non si scrive niente e le righe gia’ scritte restano dove sono.',
  'On, whoever signs up on this server comes in here by themselves. Off, you only get in with an invite — and whoever is already here stays.':
    'Acceso, chi si registra su questo server entra qui dentro da solo. Spento, si entra solo con un invito — e chi c’e’ gia’ resta dov’e’.',
  'On, you join talking. Off, the microphone is still prepared but stays muted: nothing goes out, and at the first click you talk without waiting for Windows to open the device.':
    'Acceso, si entra parlando. Spento, il microfono viene comunque preparato ma resta zittito: fuori non esce niente, e al primo clic si parla senza aspettare che Windows apra il dispositivo.',
  'One address per person in the call, to paste into OBS. It shows what they are showing -- camera, image or character -- on a transparent background, with no tiles and no names.':
    'Un indirizzo per ogni persona della chiamata, da incollare in OBS. Mostra quello che sta mostrando lei — camera, immagine o personaggio — su fondo trasparente, senza riquadri e senza nomi.',
  'One code for one person. Admins can still make multi-use ones.':
    'Un codice per una persona. Chi amministra puo’ comunque farne a piu’ usi.',
  'one day': 'un giorno',
  'One day': 'Un giorno',
  'One file did not get in:': 'Un file non e’ entrato:',
  'One file was already there: I left it alone.': 'Un file c’era gia’: l’ho lasciato stare.',
  'One file was long:': 'Un file era lungo:',
  'one moment…': 'un momento…',
  'One month': 'Un mese',
  'One of these is a secret key: once published it never comes back readable, not even to you. From here on you will only see its last four characters.':
    'Fra questi c’e’ una chiave segreta: una volta pubblicata non torna piu’ indietro leggibile, nemmeno a te. Da qui in avanti ne vedrai solo le ultime quattro cifre.',
  'One per feature: the one you leave empty is the feature that stays off, even with the right key.':
    'Uno per funzione: quello che lasci vuoto e’ la funzione che resta spenta, anche con la chiave giusta.',
  'one pinned message': 'un messaggio fissato',
  'One week': 'Una settimana',
  'One year': 'Un anno',
  'Online': 'Online',
  'Only admins broadcast, everyone else watches and writes.':
    'Trasmettono solo gli admin, gli altri guardano e scrivono.',
  'Only admins speak here: you come in to listen.':
    'Qui parlano solo gli amministratori: entrando si ascolta.',
  'Only if you want to generate images from this same service.':
    'Solo se vuoi generare immagini da questo stesso servizio.',
  'Only in the Windows app.': 'Solo nell’applicazione per Windows.',
  'Only the audio from {cosa} will go out.': 'Andra’ solo l’audio di {cosa}.',
  'only the owner hands over ownership': 'solo il proprietario passa la proprieta’',
  'Only the people you invite see it: for everyone else this channel does not exist, neither in the list nor when searching the messages. Whoever administers the space sees it anyway.':
    'Lo vedono solo le persone che inviti: per tutti gli altri questo canale non esiste, ne’ nell’elenco ne’ cercando fra i messaggi. Chi amministra lo spazio lo vede comunque.',
  'Only the video goes: whatever plays on your computer stays with you.':
    'Va solo il video: quello che suona dal tuo computer resta a te.',
  'Only what they are showing, with its audio: no tiles, no faces.':
    'Solo cio’ che sta mostrando, con il suo audio: nessun riquadro, nessuna faccia.',
  'Only when I am mentioned': 'Solo quando mi nominano',
  'only whoever administers the server can create a space open to everyone: yours starts private, and whoever you invite comes in':
    'uno spazio aperto a tutti lo puo’ creare solo chi amministra il server: il tuo nasce privato, e ci entra chi inviti',
  'Only whoever is speaking': 'Solo chi parla',
  'only whoever requested it or a moderator can stop it':
    'solo chi l’ha richiesto o un moderatore puo’ fermarlo',
  'Open in the browser': 'Apri nel browser',
  'Open invites': 'Inviti aperti',
  'Open spaces and channels': 'Apri spazi e canali',
  'Open the channel chat': 'Apri la chat del canale',
  'Open the session': 'Apri la sessione',
  'Open to anyone with an account': 'Aperto a chiunque abbia un account',
  'Opening one is for whoever may share in this channel.':
    'Aprirla e’ di chi ha il permesso di condividere in questo canale.',
  'Optional.': 'Facoltativa.',
  'Output': 'Uscita',
  'Output volume': 'Volume in uscita',
  'Over and under': 'Sopra e sotto',
  'Overlay': 'Overlay',
  'Overview': 'Panoramica',
  'Ownership': 'Proprieta’',
  'ownership can only be handed to a friend': 'la proprieta’ si puo’ passare soltanto a un amico',
  'Pairs that must never land on the same colour':
    'Coppie che non devono finire sullo stesso colore',
  'Participant': 'Partecipante',
  'Password': 'Password',
  'Password changed.': 'Password cambiata.',
  'Password changed. {quante} sessions on the other devices were closed.':
    'Password cambiata. Chiuse {quante} sessioni sugli altri dispositivi.',
  'Paste a palette address -- or even just its colours -- and it becomes a whole theme.':
    'Incolla l’indirizzo di una tavolozza — o anche solo i suoi colori — e diventa un tema intero.',
  'Paste a YouTube address': 'Incolla un indirizzo di YouTube',
  'Paste a YouTube address: the video will appear in the call as a share.':
    'Incolla un indirizzo di YouTube: il video comparira’ nella chiamata come una condivisione.',
  'paste it here': 'incolla qui',
  'path outside the library': 'percorso fuori dalla biblioteca',
  'Pause': 'Pausa',
  'Pause for everyone': 'Metti in pausa per tutti',
  'paused': 'in pausa',
  'People in a room': 'Persone in una stanza',
  'People who already have an account on this server.':
    'Chi ha gia’ un account su questo server.',
  'Perchance has no public API: its image generators are paid for by the ads shown on their page, and their author has stated that they cannot be used through an API. Using them anyway would mean getting around the way that service pays for itself.':
    'Perchance non offre un’API pubblica: i suoi generatori di immagini sono finanziati dalla pubblicita’ mostrata sulla loro pagina, e il loro autore ha dichiarato che non e’ possibile usarli da un’API. Usarli lo stesso vorrebbe dire aggirare il modo in cui quel servizio si paga.',
  'Permanent': 'Permanente',
  'Permissions': 'Permessi',
  'Person': 'Persona',
  'Photo by {autore} on Unsplash': 'Foto di {autore} su Unsplash',
  'Pick a channel on the left.': 'Scegli un canale a sinistra.',
  'Pick a person…': 'Scegli una persona…',
  'pick another member of the space': 'scegli un altro membro dello spazio',
  'Pick some audio files -- many at once is fine, long ones too':
    'Scegli dei file audio — anche tanti insieme, anche lunghi',
  'Pick the category or channel to write the exceptions on.':
    'Scegli la categoria o il canale su cui scrivere le eccezioni.',
  'Picking the line back up': 'Sto riprendendo la linea',
  'picking the line back up...': 'riprendo la linea…',
  'Pin to the top of the channel': 'Fissa in cima al canale',
  'Pinned in this channel': 'Fissato in questo canale',
  'Play': 'Metti',
  'Play for everyone': 'Riproduci per tutti',
  'Play here': 'Suona qui',
  'Play it back': 'Riascolta',
  'Play the sound': 'Suona',
  'Playback commands need a Spotify Premium account.':
    'I comandi di riproduzione richiedono un account Spotify Premium.',
  'Port': 'Porta',
  'Position': 'Posizione',
  'Position in the video': 'Posizione nel video',
  'Preferences': 'Preferenze',
  'Press a key...': 'Premi un tasto…',
  'Press the key you want to use. Ctrl, Shift and Alt work even while you type in the chat; a letter, instead, just gets typed, and there the microphone stays closed.':
    'Premi il tasto che vuoi usare. Ctrl, Shift e Alt vanno bene anche mentre scrivi in chat; una lettera invece la si scrive e basta, e li’ il microfono resta chiuso.',
  'Preview': 'Anteprima',
  'preview image not available': 'immagine anteprima non disponibile',
  'preview image unavailable': 'immagine anteprima non disponibile',
  'Preview: nobody is seeing this.': 'Anteprima: non la sta vedendo nessuno.',
  'Previous week': 'Settimana prima',
  'priority {valore}': 'priorita’ {valore}',
  'Priority: {valore}': 'Priorita’: {valore}',
  'Private': 'Privato',
  'Private: only invited people see it': 'Privato: lo vedono solo gli invitati',
  'Problem with a device: {errore}': 'Problema con un dispositivo: {errore}',
  'Problems': 'Problemi',
  'Profile': 'Profilo',
  'Projects': 'Progetti',
  'Protanopia': 'Protanopia',
  'Provider': 'Provider',
  'Publish': 'Pubblica',
  'Publish {quanti} fields': 'Pubblica {quanti} campi',
  'Publish 1 field': 'Pubblica 1 campo',
  'Publish these {quanti} fields?': 'Pubblicare questi {quanti} campi?',
  'Publish this field?': 'Pubblicare questo campo?',
  'Publish to the server': 'Pubblica sul server',
  'published, and already active': 'pubblicato, e gia’ attivo',
  'publishing...': 'pubblico…',
  'PulseTalk': 'PulseTalk',
  'PulseTalk {versione} is needed': 'Serve PulseTalk {versione}',
  'PulseTalk {versione} is out.': 'C’e’ PulseTalk {versione}.',
  'PulseTalk {versione} is ready.': 'PulseTalk {versione} e’ pronta.',
  'PulseTalk has stopped.': 'PulseTalk si e’ fermata.',
  'PulseTalk is not a service: it is a program running on someone’s machine. Whoever set it up gives you the address, along with the invite code.':
    'PulseTalk non e’ un servizio: e’ un programma che gira su una macchina di qualcuno. L’indirizzo te lo da’ chi l’ha acceso, insieme al codice di invito.',
  'PulseTalk reopens by itself.': 'PulseTalk si riapre da sola.',
  "PulseTalk was born dark for a reason that still holds: next to a tile showing somebody else's screen, every light pixel is glare to climb over to get back to reading. By day, outside calls, it is exactly the opposite — and this theme exists for that.":
    'PulseTalk e’ nata scura per un motivo che vale ancora: accanto a un riquadro che mostra lo schermo di qualcun altro, ogni pixel chiaro e’ luce da scavalcare per tornare a leggere. Di giorno, fuori dalle chiamate, e’ pero’ esattamente il contrario — e questo tema esiste per quello.',
  'PulseTalk writes the row when somebody presses «record», and a tone everyone in the room hears goes out with it. Anyone using a modified program, or opening a screen recorder alongside, leaves no row: this list says what happened along the normal road, which is the only one that can be demanded.':
    'La riga la scrive PulseTalk quando qualcuno preme «registra», e con lei parte un tono che sentono tutti in stanza. Chi usa un programma modificato, o apre un registratore di schermo di fianco, non lascia nessuna riga: questo elenco dice cosa e’ successo passando dalla strada normale, che e’ l’unica che si possa pretendere.',
  'Push to talk': 'Premi per parlare',
  'Put back in the grid': 'Rimetti nella griglia',
  'Put everything back': 'Rimetti tutto com’era',
  'Put everything back as it was': 'Rimetti tutto com’era',
  'Put in the foreground': 'Metti in primo piano',
  'Put in the foreground — from there a click points':
    'Metti in sovraimpressione — da li’ il clic indica',
  'Put it back as it was': 'Rimetti com’era',
  'Put it back in the top right': 'Rimettilo in alto a destra',
  'Put the people back alongside': 'Rimetti le persone accanto',
  'Quality': 'Qualita’',
  'Queued': 'In coda',
  'Queued: starts when the current one ends': 'In coda: parte quando finisce quello di adesso',
  'React': 'Reagisci',
  'Read': 'Letto',
  'Reading...': 'Sto leggendo…',
  'Record': 'Registra',
  'Record {cosa}': 'Registra {cosa}',
  'Recording a call means taking other people’s voices home. Here you decide on what terms it can be done on this server, and read who did it.':
    'Registrare una chiamata vuol dire portarsi a casa la voce di altre persone. Qui si decide a quali condizioni si puo’ fare su questo server, e si legge chi lo ha fatto.',
  'Recording ended': 'Registrazione finita',
  'Recording is forbidden on this server.': 'Su questo server le registrazioni sono vietate.',
  'Recording started': 'Registrazione iniziata',
  'Recordings': 'Registrazioni',
  'recordings are forbidden on this server': 'su questo server le registrazioni sono vietate',
  'recovery by email is not active on this server':
    'su questo server il recupero per posta non e’ attivo',
  'Redirect address': 'Indirizzo di ritorno',
  'Redo only:': 'Rifai solo:',
  'Redo the calibration': 'Rifai la taratura',
  'reducing: bandwidth': 'riduco: banda',
  'reducing: processor': 'riduco: processore',
  'remove': 'togli',
  'Remove': 'Togli',
  'Remove {nome}': 'Togli {nome}',
  'Remove from the queue': 'Togli dalla coda',
  'Remove the exception for {nome}': 'Togli l’eccezione per {nome}',
  'Remove this sound': 'Togli questo suono',
  'Remove your sound': 'Togli il tuo suono',
  'Rename': 'Rinomina',
  'Rename {nome}': 'Rinomina {nome}',
  'Reopening PulseTalk.': 'Sto riaprendo PulseTalk.',
  'Repeat the new password': 'Ripeti la nuova password',
  'Repeat the password': 'Ripeti la password',
  'Repeat the sound, not the name of the letter, in three takes. Wait for the signal and make two roughly one-second sounds with a short pause between. Use your normal voice, then a little higher and a little lower, without shouting or whispering. At the end we check which letters are still being confused.':
    'Ripeti il suono, non il nome della lettera, in tre prese. Aspetta il segnale e fai due emissioni di circa un secondo con una breve pausa. Usa la voce normale, poi un po’ più alta e più bassa, senza gridare o sussurrare. Alla fine controlliamo quali lettere restano confuse.',
  'Replace': 'Sostituisci',
  'Replay': 'Riascolto',
  'Replay off': 'Riascolto spento',
  'Replay off: turn it back on in the settings, Audio section':
    'Riascolto spento: si riaccende nelle impostazioni, sezione Audio',
  'Replay the last {secondi} seconds': 'Riascolta gli ultimi {secondi} secondi',
  'replaying the last {secondi} seconds': 'riascolto gli ultimi {secondi} secondi',
  'Reply': 'Rispondi',
  'replying to': 'rispondi a',
  'Request activation': 'Richiedi attivazione',
  'request cancelled': 'richiesta annullata',
  'Request sent.': 'Richiesta mandata.',
  'Requested by {chi} through {servizio}. Each person decides for themselves: whoever accepts is transcribed, whoever refuses is not, and the room carries on anyway.':
    'Richiesto da {chi} tramite {servizio}. Ognuno decide per sé: chi accetta viene trascritto, chi rifiuta no, e la stanza va avanti comunque.',
  'Reset zoom to 100%': 'Reset zoom al 100%',
  'Reset zoom to 100% (double-click works too)': 'Reset zoom al 100% (anche con doppio clic)',
  'Resolution, frames, bitrate and codec measured on the connection, when you move the pointer over a tile. It is the only way to know whether you are really sending what you asked for.':
    'Risoluzione, fotogrammi, bitrate e codec misurati sulla connessione, passando il puntatore sopra a un riquadro. E’ l’unico modo per sapere se stai davvero mandando quello che hai chiesto.',
  'Restart to use the new version': 'Riavvia per usare la nuova versione',
  'Resume': 'Riprendi',
  'Right Alt': 'Alt destro',
  'Right Ctrl': 'Ctrl destro',
  'Right Shift': 'Shift destro',
  'Right Windows': 'Windows destro',
  'Role': 'Ruolo',
  'Role colour': 'Colore del ruolo',
  'role not found': 'ruolo inesistente',
  'Roles': 'Ruoli',
  'Roomy': 'Comoda',
  'route not found': 'rotta inesistente',
  'Rules': 'Regole',
  'Saturation': 'Saturazione',
  'Save': 'Salva',
  'Save the image': 'Salva l’immagine',
  'saved here': 'salvata qui',
  'Saved.': 'Salvato.',
  'Saving failed: {perche’}. Press Record to try the last take again.':
    'Salvataggio non riuscito: {perche’}. Premi Registra per riprovare l’ultima presa.',
  'saving…': 'salvo…',
  'Saving…': 'Salvo…',
  'Say «a», twice for about a second, with a short pause':
    'Di’ «a», due volte per circa un secondo, con una breve pausa',
  'Say «e», twice for about a second, with a short pause':
    'Di’ «e», due volte per circa un secondo, con una breve pausa',
  'Say «i», twice for about a second, with a short pause':
    'Di’ «i», due volte per circa un secondo, con una breve pausa',
  'Say «o», twice for about a second, with a short pause':
    'Di’ «o», due volte per circa un secondo, con una breve pausa',
  'Say «u», twice for about a second, with a short pause':
    'Di’ «u», due volte per circa un secondo, con una breve pausa',
  'Say a vowel and hold it: the letter at the top is the one the detector is picking. If it is not the one you are saying, the calibration below is the cure.':
    'Di’ una vocale e tienila: la lettera in cima e’ quella che il rilevatore sta scegliendo. Se non e’ quella che stai dicendo, la taratura qui sotto e’ il rimedio.',
  'Scheduled': 'In programma',
  'Screen {numero}': 'Schermo {numero}',
  'Screen sharing is not available in this browser.':
    'La condivisione dello schermo non e’ disponibile in questo browser.',
  'Screens': 'Schermi',
  'Scroll spaces towards the end': 'Scorri gli spazi verso la fine',
  'Scroll spaces towards the start': 'Scorri gli spazi verso l’inizio',
  'scroll up to read the earlier ones': 'risali per leggere quelli prima',
  'Search': 'Cerca',
  'Search by name': 'Cerca per nome',
  'Search for a GIF': 'Cerca una GIF',
  'Search for a track': 'Cerca un brano',
  'Search in {spazio}…': 'Cerca in {spazio}…',
  'Search the library and add something to the queue.':
    'Cerca nella biblioteca e metti qualcosa in coda.',
  'Search the messages': 'Cerca nei messaggi',
  'Search the web for images': 'Cerca immagini sul web',
  'Search them on Unsplash, or generate them from a Stable Diffusion on your network.':
    'Cercarle su Unsplash, o generarle da una Stable Diffusion sulla tua rete.',
  'Search your friends': 'Cerca fra i tuoi amici',
  'Searches every channel in this space. The index lives on the NAS: no message leaves the house to be searched.':
    'Cerca in tutti i canali di questo spazio. L’indice sta sul NAS: nessun messaggio esce di casa per essere cercato.',
  'Searches the web for existing images; does not generate any':
    'Cerca immagini esistenti sul web; non genera immagini',
  'searching…': 'cerco…',
  'Searching…': 'Cerco…',
  'See it large': 'Guarda in grande',
  'See your friends': 'Guarda gli amici',
  'Send {nome}': 'Invia {nome}',
  'Send a direct message': 'Manda un messaggio diretto',
  'Send me the code': 'Mandami il codice',
  'Sender': 'Mittente',
  'sending…': 'mando…',
  'Sent': 'Inviato',
  'Server address': 'Indirizzo del server',
  'server address and sender are missing': 'mancano indirizzo del server e mittente',
  'Server icon': 'Icona del server',
  'Server owner': 'Proprietario del server',
  'Server settings': 'Impostazioni del server',
  'Server sounds': 'Suoni del server',
  'Server: {nome}. Switch server.': 'Server: {nome}. Cambia server.',
  'Servers': 'Server',
  'Service address': 'Indirizzo del servizio',
  'session not found': 'sessione inesistente',
  'Set the password again': 'Rimetti la password',
  'set, ends in {coda} — type to replace it':
    'impostata, finisce con {coda} — scrivi per sostituirla',
  'Settings': 'Impostazioni',
  'Settings → Account → Connect a device': 'Impostazioni → Account → Collega un dispositivo',
  'Settings of {nome}': 'Impostazioni di {nome}',
  'Settings of {nome} — quality, audio, source':
    'Impostazioni di {nome} — qualita’, audio, sorgente',
  'Share': 'Condividi',
  'Share a screen or a window': 'Condividi uno schermo o una finestra',
  'Share a screen, a window or some audio': 'Condividi uno schermo, una finestra o un audio',
  'Share quality': 'Qualita’ della condivisione',
  'Share the audio only, no picture. For music: nothing to look at on the other side, and the whole bandwidth goes to the sound instead of a still window.':
    'Condividi solo l’audio, senza immagine. Per la musica: niente riquadro da guardare dall’altra parte, e tutta la banda va al suono invece che a una finestra ferma.',
  'Shared GIF': 'GIF condivisa',
  'Shared queue': 'Coda condivisa',
  'Shared screen': 'Schermo condiviso',
  'Shared video': 'Video condiviso',
  'Shared YouTube video': 'Video YouTube condiviso',
  'sharing': 'condivisione',
  'Sharing cancelled.': 'Condivisione annullata.',
  'Sharing ended': 'Condivisione finita',
  'Sharing interrupted.': 'Condivisione interrotta.',
  'Sharing right now': 'Sta condividendo',
  'Sharing started': 'Condivisione iniziata',
  'Sharing taken away by {chi}.': 'Condivisione tolta da {chi}.',
  'Sharing taken away.': 'Condivisione tolta.',
  'Show me a code': 'Mostrami un codice',
  'Show names': 'Visualizza nomi',
  'Show servers and channels': 'Mostra server e canali',
  'Show the overlay during calls': 'Mostra l’overlay durante le chiamate',
  'Show the people': 'Mostra gli utenti',
  'Show the real numbers on the tiles': 'Mostra i numeri veri sui riquadri',
  'Side by side': 'Affiancato',
  'Sign in': 'Entra',
  'Sign in with another account': 'Entra con un altro account',
  'Sign in with the new password': 'Entra con la password nuova',
  'Sign out': 'Esci',
  'Sign out of this device': 'Esci da questo dispositivo',
  'Sign-in': 'Accesso',
  'silence': 'silenzio',
  'Silence everything: you do not hear and are not heard':
    'Silenzia tutto: non senti e non ti sentono',
  'silent': 'zitto',
  'Simultaneous shares, per person': 'Condivisioni insieme, per persona',
  'Since the first person came in. It resets when the channel empties out.':
    'Da quando e’ entrato il primo. Si azzera quando il canale resta vuoto.',
  'Six characters, from the email.': 'Sei caratteri, dalla mail.',
  'Six characters. Good for fifteen minutes, and used once.':
    'Sei caratteri. Vale un quarto d’ora, e si usa una volta sola.',
  'Six months': 'Sei mesi',
  'size missing or invalid': 'dimensione mancante o non valida',
  'Some chosen devices are not responding': 'Dei dispositivi scelti non rispondono',
  'Somebody came in': 'E’ entrato qualcuno',
  'Somebody left': 'E’ uscito qualcuno',
  'someone': 'qualcuno',
  'Someone': 'Qualcuno',
  'someone else added this sound': 'questo suono l’ha messo qualcun altro',
  'Someone in the room had not agreed: their voice is not in the file, their picture is if the recording was of the whole call':
    'Qualcuno in stanza non aveva acconsentito: la sua voce non e’ nel file, la sua immagine si’ se la registrazione era della chiamata intera',
  'Someone wants to record you': 'Ti vogliono registrare',
  'Someone wants to tell you something': 'Ti vogliono dire una cosa',
  'Someone wants you in a live call': 'Ti vogliono in una diretta',
  'Something answers, but it is not PulseTalk ({stato}).':
    'Risponde qualcosa, ma non e’ PulseTalk ({stato}).',
  'Something answers, but it is not PulseTalk.': 'Risponde qualcosa, ma non e’ PulseTalk.',
  'Something went wrong while it was drawing the interface. What it was is below, and you can copy it.':
    'Qualcosa e’ andato storto mentre disegnava l’interfaccia. Qui sotto c’e’ cosa, e si puo’ copiare.',
  'Sooner or later it is not enough: someone opens a torrent, someone else joins the call, and the same share has to fit in half the space. Here you decide what to lose first — because something gets lost anyway, and choosing it is better than letting the encoder decide.':
    'Prima o poi non basta: qualcuno apre un torrent, qualcun altro sale in chiamata, e la stessa condivisione deve stare in meta’ dello spazio. Qui si decide cosa perdere per primo — perche’ qualcosa si perde comunque, e sceglierlo e’ meglio che lasciarlo decidere al codificatore.',
  'Sound emoji': 'Emoji del suono',
  'Sound name': 'Nome del suono',
  'Sound the actions': 'Suona le azioni',
  'sound unavailable': 'suono non disponibile',
  'Sound volume': 'Volume dei suoni',
  'Sounds': 'Suoni',
  'Sounds each, per server': 'Suoni a testa, per server',
  'Sounds per server': 'Suoni per server',
  'Source: {pagina}': 'Fonte: {pagina}',
  'Space bar': 'Barra spaziatrice',
  'space not found': 'spazio inesistente',
  'Speak into the microphone': 'Parla al microfono',
  'Speaker': 'Altoparlante',
  'Speakers': 'Altoparlanti',
  'speaking': 'sta parlando',
  'speech-to-text not configured': 'speech-to-text non configurato',
  'Spotify app': 'Applicazione Spotify',
  'Spotify Client ID': 'Client ID Spotify',
  'Spotify Client secret': 'Client secret Spotify',
  'Spotify does not allow this operation for this account. Playback commands need Spotify Premium.':
    'Spotify non consente questa operazione a questo account. I comandi di riproduzione richiedono Spotify Premium.',
  'Spotify has no public API for Jam sessions: the shared queue is PulseTalk’s, and each participant plays on their own account.':
    'Spotify non offre un’API pubblica per le sessioni Jam: la coda condivisa e’ di PulseTalk, e ogni partecipante suona sul proprio account.',
  'Spotify is not configured on this server': 'Spotify non e’ configurato su questo server',
  'Spotify is not connected to this account': 'Spotify non e’ collegato a questo account',
  'Spotify refused the code exchange': 'Spotify ha rifiutato lo scambio del codice',
  'Spotify refused the token: reconnect the account.':
    'Spotify ha rifiutato il gettone: ricollega l’account.',
  'Stable Diffusion at home': 'Stable Diffusion in casa',
  'stage': 'palco',
  'Stage channel': 'Canale da palco',
  'Stage: admins speak, everyone else listens': 'Palco: parlano gli admin, gli altri ascoltano',
  'standard player': 'player standard',
  'Start over': 'Ricomincia da capo',
  'Start receiving the share from {nome}, picture and sound':
    'Comincia a ricevere la condivisione di {nome}, immagine e suono',
  'Start the calibration': 'Comincia la taratura',
  'Start with Windows': 'Parti insieme a Windows',
  'Starting point': 'Punto di partenza',
  'Status': 'Stato',
  'stereo': 'stereo',
  'Stop': 'Ferma',
  'Stop {nome}': 'Smetti {nome}',
  'Stop and save: you are recording {nome}': 'Ferma e salva: stai registrando {nome}',
  'Stop being friends with {nome}': 'Smetti di essere amico di {nome}',
  'Stop hearing yourself': 'Smetti di sentirti',
  'Stop replying to this message': 'Non rispondere piu’ a questo messaggio',
  'Stop sharing': 'Smetti di condividere',
  'Stop sharing {nome}': 'Smetti di condividere {nome}',
  'Stop telling me when {nome} joins': 'Smetti di avvisarmi quando entra {nome}',
  'Stop the test': 'Ferma la prova',
  'Stop watching and listening — frees up a slot':
    'Smetti di guardare e ascoltare — libera un posto',
  'Structure': 'Struttura',
  'STT provider unreachable': 'provider STT non raggiungibile',
  'STT quota or limit used up': 'quota o limite STT esaurito',
  'Summarise the conversation': 'Riassumi conversazione',
  'Summary generated by the AI': 'Riassunto generato dall’AI',
  'Switch server ({quanti} connected)': 'Cambia server ({quanti} collegati)',
  'Switches, not permissions: those live in the roles.':
    'Interruttori, non permessi: quelli stanno nei ruoli.',
  'Tail after release': 'Coda dopo il rilascio',
  'Take {ruolo} away from {nome}': 'Togli {ruolo} a {nome}',
  'Take away {ruolo}': 'Togli {ruolo}',
  'Take out of the foreground': 'Togli dal primo piano',
  'Take sharing away': 'Togli la condivisione',
  'Taken away from them: {cosa}': 'Gli e’ stato tolto: {cosa}',
  'Talk and watch where the bar gets to. The mark is the threshold: below it the microphone does not transmit and the bar turns grey. Raise it until the silence stays left of the mark and the voice goes past it.':
    'Parla e guarda dove arriva la barra. Il segno e’ la soglia: sotto, il microfono non trasmette e la barra diventa grigia. Si alza finche’ il silenzio resta a sinistra del segno e la voce lo supera.',
  'TALK_AI_API_KEY and TALK_AI_IMAGE_MODEL are needed':
    'servono TALK_AI_API_KEY e TALK_AI_IMAGE_MODEL',
  'TALK_IMMAGINI_URL with the WebUI address is needed':
    'serve TALK_IMMAGINI_URL con l’indirizzo della WebUI',
  'talk.home.net': 'talk.casa.it',
  'Tell me when {nome} joins a voice channel': 'Avvisami quando {nome} entra in un vocale',
  'Ten minutes without speaking. The app sets it on its own.':
    'Dieci minuti senza parlare. Lo mette l’applicazione da sola.',
  'Tenor': 'Tenor',
  'Tenor does not respond ({stato})': 'Tenor non risponde ({stato})',
  'Tenor first. Giphy comes into play only if Tenor is not there.':
    'Tenor per primo. Giphy entra in gioco solo se Tenor non c’e’.',
  'Tenor key': 'Chiave Tenor',
  'Test': 'Prova',
  'Test bench': 'Banco di prova',
  'Test the chat': 'Prova la chat',
  'Test the connection': 'Prova il collegamento',
  'Test the microphone': 'Prova il microfono',
  'Test the transcription': 'Prova la trascrizione',
  'Text': 'Testo',
  'Text readability': 'Leggibilita’ del testo',
  'Text size': 'Dimensione del testo',
  'that file is not there': 'quel file non c’e’',
  'that person cannot be in this channel': 'quella persona non puo’ stare in questo canale',
  'that person does not exist': 'quella persona non esiste',
  'That source is not sending anything to record.':
    'Quella sorgente non sta mandando niente da registrare.',
  'the "{richiesto}" role is needed, yours is "{tuo}"':
    'serve il ruolo "{richiesto}", il tuo e’ "{tuo}"',
  'The + above is how you write to your friends.': 'Con il + qui sopra si scrive ai tuoi amici.',
  'The + in the left column is how you write to anyone with an account here.':
    'Con il + nella colonna a sinistra si scrive a chiunque abbia un account qui.',
  'The address cannot contain credentials.': 'L’indirizzo non puo’ contenere credenziali.',
  'the address must be http or https': 'l’indirizzo deve essere http o https',
  'The address of a Stable Diffusion WebUI on your network. If it is there, it generates instead of OpenAI: free, and the prompts never leave home.':
    'L’indirizzo di una Stable Diffusion WebUI sulla tua rete. Se c’e’, genera lei invece di OpenAI: gratis, e i prompt non escono da casa.',
  'The addresses expire after half a day: after that the window stays empty and permission has to be asked again. In the OBS window the character looks straight ahead — in a call the eyes follow whoever is speaking, but in there is no grid to look at.':
    'Gli indirizzi scadono dopo mezza giornata: dopo, la finestra resta vuota e va richiesto il permesso da capo. Nella finestra di OBS il personaggio guarda dritto — in chiamata gli occhi seguono chi parla, ma li’ dentro non c’e’ nessuna griglia da guardare.',
  'The Admin role has every permission by definition, including those added in future. It cannot be edited: to give less, make a role for it.':
    'Il ruolo Admin ha tutti i permessi per definizione, compresi quelli che verranno aggiunti in futuro. Non si modifica: per dare meno, si crea un ruolo apposta.',
  'the Admin role has every permission by definition: they cannot be changed':
    'il ruolo Admin ha tutti i permessi per definizione: non si modificano',
  'the AI provider answered {stato}': 'il provider AI ha risposto {stato}',
  'the AI provider does not know {percorso}: it probably speaks the other format. Try setting TALK_AI_FORMATO={formato}.':
    'il provider AI non conosce {percorso}: probabilmente parla l’altro formato. Prova a impostare TALK_AI_FORMATO={formato}.',
  'the AI provider returned no text': 'il provider AI non ha restituito testo',
  'The alternative, used only if Tenor is not there. It still gives keys to whoever asks.':
    'L’alternativa, usata solo se Tenor non c’e’. Le chiavi le da’ ancora a chi le chiede.',
  'The answer did not reach the others.': 'La risposta non e’ arrivata agli altri.',
  'The answer to ’what did you say?’, which no other app has.':
    'La risposta a ’cosa hai detto?’, che nessun’altra app ha.',
  'The app ships with English and Italian. Anything else is added by whoever runs the server, without waiting for a new version.':
    'L’app esce con inglese e italiano. Il resto lo aggiunge chi tiene il server, senza aspettare una versione nuova.',
  'the assistant bot does not have access and permission to write in this channel':
    'il bot assistente non ha accesso e permesso di scrivere in questo canale',
  'the audio of {nome}': 'l’audio di {nome}',
  'The authorisation code is missing.': 'Manca il codice di autorizzazione.',
  'The beginning of': 'L’inizio di',
  'The browser keeps the token in plain text in the site’s storage. For a permanent login the installed app is better.':
    'Il browser tiene il token in chiaro nella memoria del sito. Per un accesso permanente conviene l’app installata.',
  'The browser will not start the sound until you touch the page.':
    'Il browser non lascia partire il suono finche’ non tocchi la pagina.',
  'The calibration': 'La taratura',
  'the call': 'la chiamata',
  'The call': 'La chiamata',
  'The call cannot be recorded here: it needs the installed app.':
    'Qui non si puo’ registrare la chiamata: serve l’applicazione installata.',
  'The call connected, but the audio and video packets did not get through. If you are trying from your home network, it is almost always `use_external_ip` in livekit.yaml: with `true` the SFU announces the public address, and the router cannot send back a packet that leaves and comes in on itself. From outside, port 7882/UDP is not forwarded.':
    'La chiamata si e’ collegata, ma i pacchetti audio e video non sono passati. Se stai provando dalla rete di casa, e’ quasi sempre `use_external_ip` in livekit.yaml: con `true` la SFU annuncia l’indirizzo pubblico, e il router non sa rimandare indietro un pacchetto che esce e rientra da se’. Da fuori, la porta 7882/UDP non e’ inoltrata.',
  'The call window is being recorded: if your camera is on, your picture is in the file. The switch next to this is about the voice.':
    'Sta registrando la finestra della chiamata: se hai la camera accesa, la tua immagine e’ nel file. L’interruttore qui accanto riguarda la voce.',
  'The canvas produced no video track.': 'Il canvas non ha prodotto una traccia video.',
  'The cap on the column. Past that number, the faces left are those who spoke most recently, which is what you are trying to find out. Off: everyone is there, even twenty of them.':
    'Il tetto alla colonna. Oltre quel numero restano le facce di chi ha parlato piu’ di recente, che e’ cio’ che si sta cercando di sapere. Disattivato: ci sono tutti, anche in venti.',
  'The capture returned no video.': 'La cattura non ha restituito nessun video.',
  'The ceiling for each shared screen, not the room’s total: three people sharing together ask three times as much of your upload line. The slider goes up to 128, which is the technical ceiling and not a value to use — the app asks for 50 at most, which is the «No compromises» preset, so from 50 up this field means «no limit». Lowering it shrinks every preset without removing any: whoever picks 4K60 still gets it, within the bandwidth you leave them. For reference: free Discord stops at 2.5, Nitro at 8.':
    'Il tetto per ogni schermo condiviso, non il totale della stanza: tre persone che condividono insieme ne chiedono tre volte tanto alla tua linea in salita. Il cursore arriva a 128, che e’ il tetto tecnico e non una misura da usare — l’applicazione ne chiede al massimo 50, che e’ il preset «Senza compromessi», quindi da 50 in su questo campo vuol dire «nessun limite». Abbassarlo rimpicciolisce tutti i preset senza toglierne nessuno: chi sceglie 4K60 lo ottiene comunque, dentro alla banda che gli lasci. Per riferimento: Discord gratis si ferma a 2,5, Nitro a 8.',
  'The ceilings': 'I tetti',
  'The channels inside are not lost: they stay where they are, with no category, at the top of the list.':
    'I canali dentro non si perdono: restano dove sono, senza categoria, in cima all’elenco.',
  "The character opens its mouth on your voice, and turns its eyes towards whoever is speaking closest to you in the grid. The viewer's own computer draws it, using audio it is already receiving: no extra video goes out and it costs nobody any bandwidth.":
    'Il personaggio apre la bocca sulla tua voce, e gira gli occhi verso chi sta parlando piu’ vicino a te nella griglia. Lo disegna il computer di chi guarda, usando l’audio che sta gia’ ricevendo: non parte nessun video in piu’ e non costa banda a nessuno.',
  'The chosen camera': 'La camera scelta',
  'The chosen microphone': 'Il microfono scelto',
  'The chosen speakers': 'Gli altoparlanti scelti',
  'the chunk was interrupted': 'il pezzo si e’ interrotto',
  'The code': 'Il codice',
  'The code is not shown: the server does not have it. Cancelling one makes it useless straight away, even for someone who already received it.':
    'Il codice non compare: il server non ce l’ha. Annullarne uno lo rende inservibile subito, anche per chi lo aveva gia’ ricevuto.',
  'The code is not valid, or it has already been used. Codes work once: ask for another one.':
    'Il codice non e’ valido, o e’ gia’ stato usato. I codici valgono una volta sola: fattene dare un altro.',
  'The code you were given': 'Il codice che ti e’ arrivato',
  "The computer's audio will go out, except PulseTalk's own.":
    'Andra’ l’audio del computer, tranne quello di PulseTalk.',
  'the confirmation is missing: like this it is no use for getting back in':
    'manca la conferma: cosi’ non serve a rientrare',
  'the content is not in a usable format': 'il contenuto non ha un formato utilizzabile',
  'the content is too big': 'il contenuto e’ troppo grande',
  'The control plane answers, but the SFU does not. It is usually one of three things: the livekit container did not start; SFU_URL in .env points to an address unreachable from here; or the reverse proxy does not have that name, or does not have WebSocket support switched on.':
    "Il piano di controllo risponde, ma la SFU no. Di solito e' una di tre cose: il container livekit non e' partito; SFU_URL nel .env punta a un indirizzo che da qui non si raggiunge; oppure il reverse proxy non ha quel nome, o non ha il supporto WebSocket acceso.",
  'The controls belong to whoever may share. You can add tracks to the queue.':
    'I comandi sono di chi ha il permesso di condividere. Puoi aggiungere brani alla coda.',
  'the conversation with {nome}': 'la conversazione con {nome}',
  'the current password is not correct': 'la password attuale non e’ corretta',
  'The curve of the light. Above 100 it lifts the mid tones and leaves black and white where they are: it is the knob for glare — on a glossy panel in daylight a dark background sinks into the reflection, and this is what brings it back.':
    'La curva della luce. Sopra a 100 solleva i mezzitoni e lascia il nero e il bianco dove sono: e’ la manopola dei riflessi — su un pannello lucido di giorno un fondo scuro affonda nel riflesso, e questa e’ la cosa che lo riporta a galla.',
  'the date is not valid': 'la data non e’ valida',
  'The difference between speaking and playing, and they really are two different trades.':
    'La differenza fra parlare e suonare, e sono davvero due mestieri diversi.',
  'the display name cannot be empty': 'il nome visibile non puo’ essere vuoto',
  'the duration must be more than zero and no more than 48 hours':
    'la durata deve essere maggiore di zero e non superare 48 ore',
  'The email address is needed.': 'Serve l’indirizzo di posta.',
  'the end comes before the start': 'la fine viene prima dell’inizio',
  'the end is not valid': 'la fine non e’ valida',
  'The event stream answered {stato}.': 'Il flusso degli eventi ha risposto {stato}.',
  'The eyes': 'Gli occhi',
  'The eyes do not shake on their own: what you see at full voice is the whole face shaking, and that is the curve below. To speak loudly without anything vibrating, pull it down on the right.':
    'Gli occhi non tremano per conto loro: quello che si vede a voce alta e’ la faccia intera che si scuote, ed e’ la curva qui sotto. Per parlare forte senza far vibrare niente, tirala giu’ a destra.',
  'The face, one sound at a time': 'La faccia, un suono per volta',
  'The faces of whoever is in the call, above everything else, while PulseTalk is minimised.':
    'Le facce di chi e’ in chiamata, sopra a tutto il resto, mentre PulseTalk e’ ridotta a icona.',
  'The feed declares an invalid version: {versione}.':
    'Il feed dichiara una versione non valida: {versione}.',
  'The feed offers {versione}, but this server accepts at most {massima}. latest.yml and the server’s constraints are out of step.':
    'Il feed offre la {versione}, ma questo server accetta al massimo la {massima}. latest.yml e i vincoli del server non sono allineati.',
  'the file is empty': 'il file e’ vuoto',
  'the file is no longer there': 'il file non c’e’ piu’',
  'The first question, before the credentials: which of the two routes can be opened in a call. It only makes sense to touch it if you have configured both.':
    'La prima domanda, prima delle credenziali: quale delle due strade si puo’ aprire in chiamata. Ha senso toccarla solo se hai configurato tutte e due.',
  'the folder {cartella} cannot be read ({codice}): check the mount. EACCES almost always means the container is not in the group that owns the folder; ENOENT that the mount is not there':
    'la cartella {cartella} non si riesce a leggere ({codice}): controlla il montaggio. EACCES vuol dire quasi sempre che il container non e’ nel gruppo che possiede la cartella; ENOENT che il montaggio non c’e’',
  'the generation service answered {stato}': 'il servizio di generazione ha risposto {stato}',
  'the generation service does not respond': 'il servizio di generazione non risponde',
  'the generation took too long. A slow card can take minutes: try lowering TALK_IMMAGINI_PASSI.':
    'la generazione ha impiegato troppo. Una scheda lenta puo’ metterci minuti: prova ad abbassare TALK_IMMAGINI_PASSI.',
  'the hours log is not turned on on this server':
    'il registro delle ore non e’ acceso su questo server',
  'the identity of who is to be kicked is needed': 'serve l’identita’ di chi va cacciato',
  'the image provider answered {stato}': 'il provider immagini ha risposto {stato}',
  'The installed version is not a valid semver: {versione}.':
    'La versione installata non e’ una semver valida: {versione}.',
  'The invite code is required.': 'Serve il codice di invito.',
  'the key in {percorso} is not 32 bytes long: I am not touching anything':
    'la chiave in {percorso} non e’ lunga 32 byte: non tocco niente',
  'The key is missing: this address has to be copied from the right-click menu in the call.':
    'Manca la chiave: questo indirizzo va copiato dal menu del tasto destro in chiamata.',
  'the key is needed': 'serve la chiave',
  'The last {secondi} seconds of voice stay in memory, here, so you can replay them. They never touch the disk and vanish when you leave.':
    'Gli ultimi {secondi} secondi di voce restano in memoria, qui, per poterli riascoltare. Non toccano il disco e spariscono uscendo.',
  'the library plays on the listener’s computer, not from here':
    'la biblioteca suona sul computer di chi ascolta, non da qui',
  'The link opens PulseTalk in the browser with the code already filled in: whoever gets it only has to pick a username and password. The bare code is for people who have the app installed.':
    'Il link apre PulseTalk nel browser con il codice gia’ compilato: chi lo riceve deve solo scegliersi nome utente e password. Il codice nudo serve invece a chi ha l’app installata.',
  'The lowest contrast in this theme is {quanto} to 1, below the minimum that makes even large text readable. Look at the background, the dim text and the vivid colour: those are the three I measure.':
    'Il contrasto piu’ basso di questo tema e’ {quanto} a 1, sotto il minimo che rende leggibile anche solo il testo grande. Guarda il fondo, il testo smorto e il colore vivo: sono i tre che misuro.',
  'The machines you are connected to. Each has its own accounts, its own spaces and its own calls: this is where you pick the one to be in right now.':
    'Le macchine a cui sei collegato. Ognuna ha i suoi account, i suoi spazi e le sue chiamate: qui si sceglie in quale stare adesso.',
  'the mail server address or the sender is missing':
    'manca l’indirizzo del server di posta o il mittente',
  'the mail server answered: {risposta}': 'il server di posta ha risposto: {risposta}',
  'the mail server answers and accepts the credentials':
    'il server di posta risponde e accetta le credenziali',
  'the mail server closed the connection': 'il server di posta ha chiuso il collegamento',
  'the mail server did not answer within {secondi} seconds':
    'il server di posta non ha risposto entro {secondi} secondi',
  'the mail server did not complete TLS in time':
    'il server di posta non ha completato il TLS in tempo',
  'The mailbox’s one. If your service offers them, use an app-specific password instead of the account’s: it can be revoked on its own without touching the rest.':
    'Quella della casella. Se il tuo servizio le offre, usa una password dedicata alle applicazioni invece di quella dell’account: si revoca da sola senza toccare il resto.',
  'The message did not arrive.': 'Il messaggio non e’ arrivato.',
  'the message is empty': 'il messaggio e’ vuoto',
  'The microphone does not start: {errore}': 'Il microfono non parte: {errore}',
  'The microphone is needed: turn it on above with <<Speak into the microphone>>.':
    'Serve il microfono: accendilo qui sopra con «Parla al microfono».',
  'The microphone open only while you hold a key down.':
    'Il microfono aperto solo mentre tieni giu’ un tasto.',
  'The microphone volume is below the threshold: nobody can hear you':
    'Il volume del microfono sta sotto la soglia: nessuno ti sente',
  'The mode decides: off right now. Turn it off if you have closed headphones and the filter eats your consonants; turn it on if you play through speakers and hear yourself come back.':
    'La decide il modo: adesso spenta. Spegnila se hai le cuffie chiuse e il filtro ti mangia le consonanti; accendila se suoni dalle casse e ti risenti tornare indietro.',
  'The mode decides: on right now. Turn it off if you have closed headphones and the filter eats your consonants; turn it on if you play through speakers and hear yourself come back.':
    'La decide il modo: adesso accesa. Spegnila se hai le cuffie chiuse e il filtro ti mangia le consonanti; accendila se suoni dalle casse e ti risenti tornare indietro.',
  'The most common one. Green and red become teal and amber, one light and one dark, so they never land on the same colour.':
    'La piu’ comune. Verde e rosso diventano verde acqua e ambra, uno chiaro e uno scuro, e non finiscono mai sullo stesso colore.',
  'The most the server is willing to bear. It is not the quality in use — whoever streams picks that — but the wall their choice stops against.':
    'Il massimo che il server e’ disposto a reggere. Non e’ la qualita’ che si usa — quella la sceglie chi trasmette — ma il muro contro cui la sua scelta si ferma.',
  'The mouth’s one is something else and does not go through here: it only starts above a certain threshold — when shouting — and it is four times stronger.':
    'Quello della bocca e’ un’altra cosa e non passa di qui: parte solo sopra una certa soglia — quando si sta gridando — ed e’ quattro volte piu’ forte.',
  'the music service does not respond': 'il servizio di musica non risponde',
  'The name and address that show up in the recipient’s inbox. It must be a mailbox that server is authorised to use, or the message gets rejected without anyone noticing.':
    'Il nome e l’indirizzo che compaiono nella casella di chi riceve. Deve essere una casella che quel server e’ autorizzato a usare, o il messaggio viene rifiutato senza che nessuno se ne accorga.',
  'The name cannot be left empty.': 'Il nome non puo’ restare vuoto.',
  'The name comes from the file, cleaned of what websites tack on the end; change it afterwards with the pencil.':
    'Il nome lo prende dal file, ripulito da quello che i siti ci attaccano dietro; si cambia dopo con la matita.',
  'The name next to the face. With «only whoever is speaking» the overlay stays a column of circles until somebody opens their mouth.':
    'Il nome accanto alla faccia. Con «solo chi parla» l’overlay resta una colonna di cerchi finche’ qualcuno non apre bocca.',
  'The name people see instead of «Library». Looks only: «Home NAS», «Office Archive».':
    'Il nome che vedono le persone al posto di «Biblioteca». Solo estetica: «Il NAS di casa», «Archivio Ufficio».',
  'The new capture returned no video.': 'La nuova cattura non ha restituito nessun video.',
  'The new source gives no audio.': "La nuova sorgente non da' audio.",
  'the new version': 'nuova versione',
  'The new version': 'nuova versione',
  'the numbers on the tiles are off: press to turn them on':
    'i numeri sopra ai riquadri sono spenti: premi per accenderli',
  'the numbers on the tiles are on: press to turn them off':
    'i numeri sopra ai riquadri sono accesi: premi per spegnerli',
  'The one on right now:': 'Quella accesa adesso:',
  'The one with the at sign, not the display name: it is unique, so you cannot get the wrong person.':
    'Quello con la chiocciola, non il nome visibile: e’ unico, e non si sbaglia persona.',
  'The ones still valid. Cancelling them shuts the door immediately.':
    'Quelli ancora validi. Annullarli chiude la porta subito.',
  'The ones with a # are for reading, the ones with a speaker are for listening.':
    'Quelli con il # si leggono, quelli con l’altoparlante si ascoltano.',
  'The other red-green one. Same hues as deuteranopia: the axis that survives is the same.':
    'L’altra del rosso-verde. Stesse tinte della deuteranopia: l’asse che si conserva e’ lo stesso.',
  'The other server’s address, and your credentials over there. If you do not have any yet, you need an invite code for that server: that is how you come to exist on a new machine.':
    'L’indirizzo dell’altro server, e le credenziali di la’. Se non ne hai ancora, serve un codice di invito di quel server: e’ cosi’ che si esiste su una macchina nuova.',
  'The other spaces': 'Gli altri spazi',
  'The other tiles sit': 'Gli altri riquadri stanno',
  'The overlay sits in the top right of the main screen. Drag it wherever you like: it remembers where you left it.':
    'L’overlay si mette in alto a destra dello schermo principale. Trascinalo dove vuoi: si ricorda dove l’hai lasciato.',
  'the owner cannot be touched': 'il proprietario non si tocca',
  'The owner is the only one no permission can stop. There is always exactly one.':
    'Il proprietario e’ l’unico che nessun permesso puo’ fermare. Ce n’e’ sempre e solo uno.',
  'the owner stays admin': 'il proprietario resta admin',
  'the ownership has changed, reload the space': 'la proprieta’ e’ cambiata, rileggi lo spazio',
  'the page answers {stato}': 'la pagina risponde {stato}',
  'the page takes too long': 'la pagina impiega troppo tempo',
  'the password is not correct': 'la password non e’ corretta',
  'The password is too long.': 'La password e’ troppo lunga.',
  'The password must be at least {quanti} characters long.':
    'La password deve essere lunga almeno {quanti} caratteri.',
  'The path **inside the container**, not the one on the NAS. The docker-compose mounts your folder on /musica: if you followed it, write just /musica here. Empty means no library.':
    'Il percorso **dentro al container**, non quello sul NAS. Il docker-compose monta la tua cartella su /musica: se l’hai seguito, qui va scritto /musica e basta. Vuoto vuol dire nessuna biblioteca.',
  'The person': 'La persona',
  'the photo is too big: {kb} KB at most': 'la foto e’ troppo grande: al massimo {kb} KB',
  'the photo must be an image': 'la foto deve essere un’immagine',
  'The playback controls need a Premium account.':
    'I comandi di riproduzione richiedono un account Premium.',
  'The preferred GIF provider. You get it from the Google Cloud console, "Tenor" API.':
    'Il provider GIF preferito. Si prende dalla console di Google Cloud, API "Tenor".',
  'The profile photo': 'La foto del profilo',
  'The prompt goes to the configured provider and is not sent as a human message.':
    'Il prompt va al provider configurato e non viene inviato come messaggio umano.',
  'the prompt is empty': 'il prompt e’ vuoto',
  'the provider did not return a valid structured summary':
    'il provider non ha restituito un riassunto strutturato valido',
  'the provider did not return the image bytes':
    'il provider non ha restituito i byte dell immagine',
  'The PulseTalk window as it is right now: the tiles, the names, and whoever has their camera on.':
    'La finestra di PulseTalk com’e’ adesso: i riquadri, i nomi, e chi ha la camera accesa.',
  'The queue belongs to PulseTalk and many of you fill it. What plays is your own Spotify, one by one, through the official API: the account has to be connected, and the playback controls need Premium.':
    'La coda e’ di PulseTalk e la riempite in tanti. A suonare e’ il vostro Spotify, uno per uno, attraverso l’API ufficiale: serve collegare l’account, e i comandi di riproduzione richiedono Premium.',
  'the queue is empty': 'la coda e’ vuota',
  'the queue is full': 'la coda e’ piena',
  'The recogniser has been updated and the saved calibration has to be redone. Do all the letters again to sharpen the difference between similar sounds. The mouths you drew stay saved.':
    'Il riconoscimento è stato aggiornato e la taratura salvata va rifatta. Rifai tutte le lettere per migliorare la distinzione fra suoni simili. Le bocche che hai disegnato restano salvate.',
  'The recording did not start.': 'La registrazione non e’ partita.',
  'The request did not go out.': 'La richiesta non e’ partita.',
  'The room was closed.': 'La stanza e’ stata chiusa.',
  'The rule': 'La regola',
  'the screen': 'lo schermo',
  'the screen of {nome}': 'lo schermo di {nome}',
  'The second brake, and without it the first is not enough: anyone can upload, so a single person would fill the soundboard alone and the space would be full for everyone else. This ceiling is what keeps the list the group’s instead of whoever got there first.':
    'Il secondo freno, e senza di lui il primo non basta: caricare puo’ chiunque, quindi una persona sola riempirebbe la pulsantiera da sé e il posto sarebbe pieno per tutti gli altri. Questo tetto e’ cio’ che tiene l’elenco una cosa del gruppo invece che di chi e’ arrivato primo.',
  'The server address is missing: go back and pick one.':
    'Serve l’indirizzo del server: torna indietro e scegline uno.',
  'The server address is needed.': 'Serve l’indirizzo del server.',
  'The server address is required.': 'Serve l’indirizzo del server.',
  'The server allows {quanti} per person. Close one to open another.':
    'Il server ne consente {quanti} per persona. Chiudine uno per aprirne un altro.',
  'The share is going out without audio: {errore}':
    'La condivisione sta uscendo senza audio: {errore}',
  'The server answered {stato}.': 'Il server ha risposto {stato}.',
  'The server did not answer in time. Check that it is on and reachable from here.':
    'Il server non ha risposto in tempo. Controlla che sia acceso e raggiungibile da qui.',
  'the server does not offer STARTTLS: the credentials travel in plain text':
    'il server non offre STARTTLS: le credenziali viaggiano in chiaro',
  'The server gave an invalid update feed.':
    'Il server ha indicato un feed di aggiornamento non valido.',
  'The server is older than the app and does not know about Auto Writer: the server needs updating.':
    'Il server è più vecchio dell’applicazione e non conosce Auto Writer: va aggiornato il server.',
  'The server is older than the app and does not know about Auto Writer. The server needs updating.':
    'Il server e’ piu’ vecchio dell’applicazione e non conosce Auto Writer. Va aggiornato il server.',
  'the server library has no account to connect':
    'la biblioteca del server non ha account da collegare',
  'The server only keeps its fingerprint: if you lose it, make another one.':
    'Il server ne conserva solo l’impronta: se lo perdi, se ne fa un altro.',
  'The server reads the title and image with private-network protection. Switched off, the link stays plain and the preview is only fetched on hover.':
    'Il server legge titolo e immagine con protezione dalla rete privata. Se spento, il link resta semplice e l’anteprima viene richiesta solo passandoci sopra.',
  'The server requires {richiesta}, but the feed only offers {versione}. Whoever administers the server has to finish publishing it.':
    'Il server richiede la {richiesta}, ma il feed offre soltanto la {versione}. Chi amministra il server deve completare la pubblicazione.',
  'The server requires {richiesta}, but there is no installable update in the feed. Whoever administers the server has to publish the release files.':
    'Il server richiede la {richiesta}, ma nel feed non c’e’ un aggiornamento installabile. Chi amministra il server deve pubblicare i file della release.',
  'The server requires {richiesta}, but this copy is portable or a development build and cannot update itself.':
    'Il server richiede la {richiesta}, ma questa copia e’ portabile o di sviluppo e non puo’ aggiornarsi da sola.',
  'The server requires a newer PulseTalk before continuing.':
    'Il server richiede una versione piu’ nuova di PulseTalk prima di continuare.',
  'The server returned an inconsistent update decision.':
    'Il server ha restituito una decisione di aggiornamento incoerente.',
  'The server returned an invalid maximum version.':
    'Il server ha restituito una versione massima non valida.',
  'The server returned an invalid update feed.':
    'Il server ha restituito un feed di aggiornamento non valido.',
  'The server returned an unreadable client compatibility.':
    'Il server ha restituito una compatibilita client illeggibile.',
  'The server returned inconsistent version constraints.':
    'Il server ha restituito vincoli di versione incoerenti.',
  'The server returned invalid client versions.':
    'Il server ha restituito versioni client non valide.',
  'The server sounds: press one and everyone hears it':
    'I suoni del server: premili e li sentono tutti',
  'The server’s compatibility contract is incomplete.':
    'Il contratto di compatibilita del server e incompleto.',
  'The server’s maximum version comes before the required release.':
    'La versione massima del server precede la release richiesta.',
  'The service answers.': 'Il servizio risponde.',
  'the service did not return the image bytes':
    'il servizio non ha restituito i byte dell’immagine',
  'The session no longer says which video to play.':
    'La sessione non indica piu’ quale video riprodurre.',
  'the SFU does not respond: I could not send them out':
    'la SFU non risponde: non sono riuscito a mandarlo fuori',
  'The share did not start: {errore}': 'La condivisione non e’ partita: {errore}',
  'The shared queue works anyway: you can fill it together, and whoever wants to listen opens the tracks by hand.':
    'La coda condivisa funziona lo stesso: si puo’ compilare insieme, e chi vuole ascoltare apre i brani a mano.',
  'The shared queue works anyway: you see what is playing and you can add tracks.':
    'La coda condivisa funziona lo stesso: vedi cosa suona e puoi aggiungere brani.',
  'The shiver': 'Il tremore',
  'The shiver curve: five points to drag': 'La curva del tremore: cinque punti da trascinare',
  'The SMTP server to deliver to. Without it mail is off, and with it address confirmation and password recovery.':
    'Il server SMTP a cui consegnare. Senza questo la posta e’ spenta, e con lei la conferma dell’indirizzo e il recupero della password.',
  'The soundboard': 'La pulsantiera dei suoni',
  'The sounds': 'I suoni',
  'The sounds pressed during a call that everyone hears. The first row decides who adds them: anyone inside the space — the rule the soundboard was born with — or you only. If anyone adds them, the brake is not the permissions but the four numbers below: how many in all, how many each, how big and how long.':
    'I suoni che si premono in chiamata e che sentono tutti. La prima riga decide chi li mette: chiunque sia dentro allo spazio — la regola con cui la pulsantiera e’ nata — oppure tu soltanto. Se li mette chiunque, il freno non sono i permessi ma i quattro numeri qui sotto: quanti in tutto, quanti a testa, quanto grossi e quanto lunghi.',
  'The source did not start.': 'La sorgente non e’ partita.',
  'the space no longer exists': 'lo spazio non esiste piu’',
  'the space owner cannot be touched': 'il proprietario dello spazio non si tocca',
  'The spaces stay where they are: the old row comes back.':
    'Gli spazi restano dove sono: torna la fila di prima.',
  'the status duration is written in minutes': 'la durata dello stato si scrive in minuti',
  'the STT provider answered {stato}': 'il provider STT ha risposto {stato}',
  'The system would not let me write to the clipboard: copy it by hand.':
    'Il sistema non mi ha lasciato scrivere negli appunti: copialo a mano.',
  'The system would not let me write to the clipboard: select it and copy it by hand.':
    'Il sistema non mi ha lasciato scrivere negli appunti: selezionalo e copialo a mano.',
  'The theme’s colours, as they are.': 'I colori del tema, come sono.',
  'The three sliders show the mouth the detector is picking right now, blended between the calibrated sounds. Say «u», «a», «i»: if the mouth does not look like the one you drew for that sound, the fault is in the fingerprint — and it gets fixed with the calibration below, not by moving the sliders.':
    'I tre cursori mostrano la bocca che il rilevatore sta scegliendo adesso, fusa fra i suoni tarati. Di’ «u», «a», «i»: se la bocca non somiglia a quella che hai disegnato per quel suono, il difetto e’ nell’impronta — e si aggiusta con la taratura qui sotto, non spostando i cursori.',
  'The three values from the developer dashboard. They go together: a single wrong one and the authorisation does not come back.':
    'I tre valori del cruscotto per sviluppatori. Vanno insieme: uno solo sbagliato e l’autorizzazione non torna indietro.',
  'The token is empty.': 'Il token e’ vuoto.',
  'the transcript is empty': 'la trascrizione e’ vuota',
  'The twelve colours': 'I dodici colori',
  'The two eyes next to each other inside the same frame — which is how a headset almost always outputs. Anyone watching on a monitor will see just one, full screen, instead of the double.':
    "I due occhi uno accanto all'altro dentro allo stesso fotogramma — e' come esce quasi sempre un visore. Chi guarda da un monitor ne vedra' uno solo, a schermo pieno, invece del doppione.",
  'The two eyes stacked: left on top, right below. Less common than side-by-side, some capture cards and some games use it.':
    "I due occhi impilati: sinistro sopra, destro sotto. Meno diffuso dell'affiancato, lo usano alcune catture e alcuni giochi.",
  'The two knobs work on the twelve colours of the theme and on nothing else: faces, shared screens and images stay as they are sent. A camera is not the interface, and washing it out would hide what somebody is showing.':
    'Le due manopole lavorano sui dodici colori del tema e su nient’altro: facce, schermi condivisi e immagini restano come arrivano. Una camera non e’ l’interfaccia, e lavarla vorrebbe dire nascondere cio’ che qualcuno sta mostrando.',
  'The two passwords do not match.': 'Le due password non coincidono.',
  'the type must be role or user': 'il tipo dev’essere ruolo o utente',
  'the type must be text or voice': 'il tipo deve essere testo o voce',
  'The update feed must be http/https and cannot contain credentials.':
    'Il feed di aggiornamento deve essere http/https e non puo’ contenere credenziali.',
  'The update feed must be http/https and carry no credentials.':
    'Il feed di aggiornamento deve essere http/https e senza credenziali.',
  'the upload is not complete': 'il caricamento non e’ completo',
  'the upload was interrupted': 'il caricamento si e’ interrotto',
  'The username can contain letters, numbers, dot, hyphen and underscore, and must start and end with a letter or a number.':
    'Il nome utente puo’ contenere lettere, numeri, punto, trattino e trattino basso, e deve cominciare e finire con una lettera o un numero.',
  'The username cannot be longer than 32 characters.':
    'Il nome utente non puo’ superare i 32 caratteri.',
  'The username must be at least 3 characters long.':
    'Il nome utente deve essere lungo almeno 3 caratteri.',
  'The usual colours: night with blue in it.': 'I colori di sempre: notte con dentro del blu.',
  'the video': 'il video',
  'The video is open as a shared tile in the call.':
    'Il video e’ aperto come riquadro condiviso nella chiamata.',
  'the voice': 'la voce',
  'the voice of {nome}': 'la voce di {nome}',
  'The voices of people in the call do not enter the share, and nobody will hear themselves come back.':
    'Le voci di chi e’ in chiamata non entrano nella condivisione, e nessuno si sentira’ tornare indietro.',
  'The way it has always been.': 'Come e’ sempre stata.',
  'The weakest of the four against the background: {quanto} to 1':
    'La piu’ debole delle quattro sul fondo: {quanto} a 1',
  'the WebUI answered {stato}': 'la WebUI ha risposto {stato}',
  'the WebUI answers but has no API: it must be started with the --api parameter.':
    'la WebUI risponde ma non ha l’API: va avviata con il parametro --api.',
  'the WebUI does not respond on {url}: is it on, and started with --api?':
    'la WebUI non risponde su {url}: e’ accesa, e avviata con --api?',
  'The whisper did not start.': 'Il sussurro non e’ partito.',
  'The whole app is painted with these and no others. Each one says where it shows: that is all you need to decide whether to touch it.':
    'Tutta l’app e’ dipinta con questi e con nessun altro. Ognuno dice dove si vede: e’ l’unica cosa che serve per decidere se toccarlo.',
  'The whole call': 'Tutta la chiamata',
  'The window opens on its own at sign-in, instead of leaving just an icon in the tray.':
    'La finestra si apre da sola all’accesso, non resta solo un’icona nella barra.',
  'The working week, Monday to Saturday. Anyone missing did not join a single voice channel.':
    'La settimana lavorativa, da lunedi’ a sabato. Chi non compare non e’ entrato in nessun canale vocale.',
  'The YouTube player did not initialise properly.':
    'Il player di YouTube non si e’ inizializzato correttamente.',
  'The YouTube player did not start. Check the connection or any filters and try again.':
    'Il player di YouTube non si e’ avviato. Controlla la connessione o eventuali filtri e riprova.',
  'There are already {quanti} on disk.': 'Ce ne sono gia’ {quanti} sul disco.',
  'There are no spaces yet.': 'Non c’e’ ancora nessuno spazio.',
  'there are unpublished changes': 'ci sono modifiche non pubblicate',
  'there is no address to confirm': 'non c’e’ nessun indirizzo da confermare',
  'There is no channel here to attach a source to.':
    'Qui non c’e’ un canale a cui appendere una sorgente.',
  'There is no coming back from here.': 'Da qui non si torna indietro.',
  'There is no personal version, and it would be a contradiction: it is a rule that protects whoever is recorded, not whoever records. If everyone could loosen it for themselves, it would no longer protect anyone.':
    'Non c’e’ una versione personale, e sarebbe un controsenso: e’ una regola che protegge chi viene registrato, non chi registra. Se ognuno potesse allentarla per se’, non proteggerebbe piu’ nessuno.',
  'There is no personal version, and it would have nothing to measure: these are not the tastes of whoever streams but the upload line of your home, which is only one and has to be shared among everyone streaming at the same moment. Whoever streams still picks the preset they want; these ceilings say within what.':
    'Non c’e’ una versione personale, e non avrebbe niente da misurare: questi non sono i gusti di chi trasmette ma la linea in salita di casa tua, che e’ una sola e va divisa fra tutti quelli che stanno trasmettendo nello stesso momento. Chi trasmette continua a scegliere il preset che vuole; questi tetti dicono dentro a cosa.',
  'There is no personal version, and there could not be: an hours log that everyone turns on and off for themselves is not a log. Whoever works in here, though, sees all their own numbers, from their settings, with the same precision you see.':
    'Non c’e’ una versione personale, e non potrebbe esserci: un registro delle ore che ognuno accende e spegne per se’ non e’ un registro. Chi lavora qui dentro pero’ i propri numeri li vede tutti, dalle sue impostazioni, con la stessa precisione che vedi tu.',
  'there is no request': 'non c’e’ nessuna richiesta',
  'there is no room left': 'non c’e’ piu’ posto',
  'There is no server to tie this login to.': 'Non c’e’ nessun server a cui legare questo accesso.',
  'there is no transcript to summarise': 'non esiste una trascrizione da riassumere',
  'There is no transcription model: neither on your key nor on the server’s.':
    'Non c’e’ nessun modello di trascrizione: ne’ sulla tua chiave ne’ su quella del server.',
  'There is nobody else here yet.': 'Non c’e’ ancora nessun altro qui.',
  'There is nobody in here.': 'Non c’è nessuno qui dentro.',
  'There is nothing here yet. Drag in some audio files — twenty at once is fine, long ones too — and everyone in the call will hear them.':
    'Qui non c’e’ ancora niente. Trascina dentro dei file audio — anche venti insieme, anche lunghi — e li sentiranno tutti quelli in chiamata.',
  'There is nothing here yet. On this server the button board is set by whoever administers it.':
    'Qui non c’e’ ancora niente. Su questo server la pulsantiera la mette chi amministra il server.',
  'There is nothing to update on this side: it is the server that has to move up a version. The button at the top left switches to another server.':
    'Non c’e’ niente da aggiornare da questa parte: e’ il server che deve salire di versione. Con il pulsante in alto a sinistra si passa a un altro server.',
  'They are all already in.': 'Ci sono gia’ dentro tutti.',
  'They asked you': 'Ti hanno chiesto',
  'They can point': 'Possono indicare',
  'They cannot come back even with a valid invite, until they are forgiven.':
    'Non rientrano nemmeno con un invito valido, finche’ non li si perdona.',
  'They get a direct message, not a ring.': 'Gli arriva un messaggio diretto, non uno squillo.',
  'They get this': 'Gli arriva questo',
  'They go to the server and apply to everyone straight away, with no restarts: {quali}.':
    'Vanno sul server e valgono per tutti da subito, senza riavvii: {quali}.',
  'They grow slowly': 'Crescono piano',
  'They hear it and you keep hearing it too.': 'Lo sentono loro e continui a sentirlo anche tu.',
  'They hold only in here: the same name on another server is a different thing, with different permissions.':
    'Valgono solo qui dentro: lo stesso nome in un altro server e’ un’altra cosa, con altri permessi.',
  'They leave right away and cannot come back: not even with a valid invite, until you forgive them.':
    'Esce subito e non rientra: nemmeno con un invito valido, finche’ non lo perdoni.',
  'They leave right away, even mid-sentence in a voice channel. They can come back with a new invite.':
    'Esce subito da qui, anche se sta parlando in un canale vocale. Puo’ rientrare con un nuovo invito.',
  'They rise when something opens, and fall when it closes.':
    'Salgono quando qualcosa si apre, scendono quando si chiude.',
  'They said no': 'Ha detto di no',
  'They wrote to you': 'Ti ha scritto',
  'Things only useful to those who use PulseTalk for work, and that on a server of friends stay off. They stay off until you turn them on.':
    'Le cose che servono solo a chi usa PulseTalk per lavorare, e che su un server di amici non si accendono. Restano spente finche’ non le accendi tu.',
  'this account already has credentials': 'questo account ha gia’ delle credenziali',
  'this account does not have a password yet': 'questo account non ha ancora una password',
  'this address is already linked to another account':
    'questo indirizzo e’ gia’ collegato a un altro account',
  'this address is not public': 'questo indirizzo non e’ pubblico',
  'This app is {versione}, but the server accepts {massima} at most. The server has to be updated before using this client.':
    'Questa app e’ la {versione}, ma il server accetta al massimo la {massima}. Va aggiornato il server prima di usare questo client.',
  'this authorisation has expired: try again': 'questa autorizzazione e’ scaduta: riprova',
  'this call is no longer there': 'questa chiamata non c’e’ piu’',
  'this does not look like an email address': 'questo non sembra un indirizzo di posta',
  'this entry is not there': 'questa voce non c’e’',
  'this envelope is not encrypted the way I expect': 'questa busta non e’ cifrata come mi aspetto',
  'this installation has no search index': 'questa installazione non ha l’indice di ricerca',
  'This is a chat line, with a name and a time in it.':
    'Questa e’ una riga di chat, con dentro un nome e un orario.',
  'this is a text channel': 'questo e’ un canale di testo',
  'This is how it will look over whatever you are doing.':
    'Cosi’ si vedra’ sopra a quello che stai facendo.',
  'this is not a voice channel': 'questo non e’ un canale vocale',
  'This is the portable copy: it does not update by itself. Download {versione} and replace the file, or install PulseTalk.':
    'Questa e’ la copia portabile: non si aggiorna da sola. Scarica la {versione} e sostituisci il file, oppure installa PulseTalk.',
  'This is the portable version: it is updated by replacing the file, which is the whole reason a portable exists.':
    'Questa e’ la versione portabile: si aggiorna sostituendo il file, che e’ poi il motivo per cui esiste un portabile.',
  'This is what they are seeing.': 'Stanno vedendo questa.',
  'this key is too long to be a key': 'questa chiave e’ troppo lunga per essere una chiave',
  'this one': 'questo',
  'this person does not exist': 'questa persona non esiste',
  'this person has been banned from here': 'questa persona e’ stata bandita da qui',
  'this person is already in a call': 'questa persona e’ gia’ in una chiamata',
  'this person is at your level, or higher':
    'questa persona sta al tuo stesso livello, o piu’ in alto',
  'this person is higher than you in this space':
    'questa persona sta piu’ in alto di te in questo spazio',
  'this person is not in this space': 'questa persona non e’ in questo spazio',
  'this role gives more than you have': 'questo ruolo da’ piu’ di quanto tu abbia',
  'This server': 'Questo server',
  'this server already has {quanti} sounds: remove one':
    'questo server ha gia’ {quanti} suoni: toglietene uno',
  'This server does not accept the installed version.':
    'Questo server non accetta la versione installata.',
  'This server does not accept version {versione}.':
    'Questo server non accetta la versione {versione}.',
  'this server does not have the credentials for this service: they go in the .env file and the server must be restarted':
    'questo server non ha le credenziali per questo servizio: vanno messe nel .env e il server va riavviato',
  'This server does not know {percorso}. It has fallen behind the app: it needs rebuilding and restarting (on the NAS, "docker compose up -d --build" in the deploy folder).':
    'Questo server non conosce {percorso}. E’ rimasto indietro rispetto all’app: va ricostruito e riavviato (sul NAS, "docker compose up -d --build" nella cartella di deploy).',
  'this server does not publish updates': 'questo server non pubblica aggiornamenti',
  'This server has no credentials for {servizio}. Whoever administers it adds them in Settings, under Server.':
    'Questo server non ha le credenziali di {servizio}. Chi lo amministra le mette in Impostazioni, sotto Server.',
  'This server has no music folder set up. Whoever administers it does that in Settings, under Server, Music.':
    'Questo server non ha nessuna cartella della musica configurata. Chi lo amministra la imposta in Impostazioni, sotto Server, Musica.',
  'This server is behind': 'Questo server e’ indietro',
  'This server’s AI uses a single key for everyone, and there is nothing to connect from here. If you would rather use your own, ask an admin to switch on «everyone brings their own» in the server settings.':
    'L’AI di questo server usa una chiave sola, per tutti, e non c’e’ niente da collegare da qui. Se preferisci usare la tua, chiedi a chi amministra di accendere «ognuno porta la propria» nelle impostazioni del server.',
  'this service plays by itself: there is nothing to download':
    'questo servizio suona per conto suo: non c’e’ niente da scaricare',
  'This share has already ended.': 'Questa condivisione e’ gia’ terminata.',
  'this sound is no longer there': 'questo suono non c’e’ piu’',
  'This source gives no audio.': 'Questa sorgente non da’ audio.',
  'This source is no longer valid: get a new address from the call.':
    'Questa sorgente non vale piu’: fatti dare un indirizzo nuovo dalla chiamata.',
  'this source no longer exists': 'questa sorgente non esiste piu’',
  'This track cannot be played: the file may have moved.':
    'Questo brano non si riesce a suonare: forse il file e’ stato spostato.',
  'this track is no longer in the library': 'questo brano non e’ piu’ nella biblioteca',
  'this username is already taken': 'questo nome utente e’ gia’ preso',
  'This video does not allow embedded playback. Try another one.':
    'Questo video non consente la riproduzione incorporata. Provane un altro.',
  'This video no longer exists or is private.': 'Questo video non esiste piu’ o e’ privato.',
  'This WebView cannot turn the capture into a video track.':
    'Questa WebView non puo’ trasformare la cattura in una traccia video.',
  'Three days': 'Tre giorni',
  'Three months': 'Tre mesi',
  'Three sets tried on a real screen. From any of the three you can then change whatever you like.':
    'Tre insiemi provati sullo schermo vero. Da qualunque dei tre si puo’ poi cambiare quello che si vuole.',
  'Three steps, and then you never touch it again.': 'Tre passaggi, e poi non si tocca piu’.',
  'threshold {valore}': 'soglia {valore}',
  'ticket expired or invalid': 'biglietto scaduto o non valido',
  'Time spent in voice channels, counted by the server one minute at a time. Monday to Saturday.':
    'Il tempo passato nei canali vocali, contato dal server un minuto per volta. Da lunedi’ a sabato.',
  'Title': 'Titolo',
  'To get in from a phone or another computer without typing the password again.':
    'Per entrare da un telefono o da un altro computer senza riscrivere la password.',
  'to publish': 'da pubblicare',
  'to publish — until you press «Publish», the server still holds the previous one.':
    'da pubblicare — finche’ non premi «Pubblica», sul server vale ancora quello di prima.',
  'to save': 'da salvare',
  'too many AI requests, try again in a minute': 'troppe richieste AI, riprova fra un minuto',
  'too many attempts: ask for a new one': 'troppi tentativi: chiedine uno nuovo',
  'too many GIF searches, try again shortly': 'troppe ricerche GIF, riprova fra poco',
  'too many image searches': 'troppe ricerche immagini',
  'too many previews, try again shortly': 'troppe anteprime, riprova fra poco',
  'too many redirects': 'troppi reindirizzamenti',
  'Too many requests to Spotify: wait a few seconds.':
    'Troppe richieste a Spotify: aspetta qualche secondo.',
  'Topic': 'Argomento',
  'Topic (optional)': 'Argomento (facoltativo)',
  'Total': 'Totale',
  'transcription cancelled or timed out': 'trascrizione annullata o scaduta',
  'Transcription model': 'Modello di trascrizione',
  'Tritanopia': 'Tritanopia',
  'try again': 'riprova',
  'Try again': 'Riprova',
  'Trying again…': 'Riprovo…',
  'Turn audio and video off when I switch channel': 'Spegni audio e video quando cambio canale',
  'Turn the audio on': 'Attiva l’audio',
  'Turn the camera off': 'Spegni la camera',
  'Turn the camera on': 'Accendi la camera',
  'Turn the microphone back on': 'Riaccendi il microfono',
  'Two weeks': 'Due settimane',
  'Underline the links': 'Sottolinea i link',
  'Unidentified': 'Non identificato',
  'unknown action': 'azione sconosciuta',
  'unknown device': 'dispositivo sconosciuto',
  'unknown image provider: {nome}': 'provider di immagini sconosciuto: {nome}',
  'unknown measure': 'provvedimento sconosciuto',
  'unknown provider': 'provider sconosciuto',
  'unknown role: {ruolo}': 'ruolo sconosciuto: {ruolo}',
  'unknown scope': 'ambito sconosciuto',
  'unknown status': 'stato sconosciuto',
  'unknown status: {stato}': 'stato sconosciuto: {stato}',
  'unknown type': 'tipo sconosciuto',
  'Unmute': 'Togli il muto',
  'Unmute {nome}': 'Riattiva {nome}',
  'Unmute everything': 'Riattiva tutto',
  'Unmute me': 'Smutami',
  'Unmute notifications': 'Riattiva le notifiche',
  'Unmute the microphone': 'Riattiva il microfono',
  'Unmute: {nome}': 'Riattiva: {nome}',
  'Unnamed camera': 'Camera senza nome',
  'Unnamed device': 'Dispositivo senza nome',
  'Unnamed microphone': 'Microfono senza nome',
  'Unnamed output': 'Uscita senza nome',
  'Unpin': 'Togli dai fissati',
  'unread from here': 'da qui non li hai letti',
  'Unsplash is free and works for everyone. Stable Diffusion is called by the server, so the address must be one the server can see: a personal version would point at a machine unreachable from here. Images generated by the AI service follow the «Artificial intelligence» switch instead.':
    'Unsplash e’ gratuito e vale per tutti. Stable Diffusion la chiama il server, quindi l’indirizzo dev’essere uno che il server vede: una versione personale punterebbe a una macchina irraggiungibile da qui. Le immagini generate dal servizio AI seguono invece l’interruttore di «Intelligenza artificiale».',
  'Unsplash key': 'Chiave Unsplash',
  'Until I turn it back on': 'Finche’ non lo riattivo',
  'Until you change it. It is also the quickest way to forget it is on.':
    'Finche’ non lo cambi. E’ anche il modo piu’ rapido di dimenticarselo addosso.',
  'Update installed': 'Aggiornamento installato',
  'Updates': 'Aggiornamenti',
  'Upload a photo': 'Carica una foto',
  'upload not found': 'caricamento inesistente',
  'Upload some sounds': 'Carica dei suoni',
  'Uploading {fatto} of {totale}…': 'Carico {fatto} di {totale}…',
  'uploading {quanti}…': 'carico {quanti}…',
  'URL port not allowed': 'porta URL non consentita',
  'Use AI Chat with web search and sources': 'Usa AI Chat con ricerca web e fonti',
  'Use the backgrounds from this palette': 'Usa i fondi di questa tavolozza',
  'Use the browser sources': 'Usa le browser source',
  'Use the standard player right away': 'Usa subito il player standard',
  'User': 'Utente',
  'user not found': 'utente inesistente',
  'Username': 'Nome utente',
  'Username and password are both required.': 'Servono nome utente e password.',
  'username and password are needed': 'servono nome utente e password',
  'uses must be between 1 and {massimo}': 'gli usi devono stare fra 1 e {massimo}',
  'Usually it is the mailbox itself. Leave it empty only for a server that does not ask you to authenticate.':
    'Di solito e’ la casella stessa. Lascialo vuoto solo per un server che non chiede di autenticarsi.',
  'Valid for': 'Valido per',
  'Via {fonte}': 'Via {fonte}',
  'Video': 'Video',
  'Visual density': 'Densita’ visiva',
  'Voice': 'Voce',
  'Voice volume': 'Volume della voce',
  'Volume': 'Volume',
  'Volume of {nome}': 'Volume di {nome}',
  'Volume of the server sounds': 'Volume dei suoni del server',
  'Waiting for an answer': 'In attesa di risposta',
  'Waiting for an answer...': 'Aspetti una risposta…',
  'waiting for consent': 'attende il consenso',
  'Waiting for permission from whoever you are about to record...':
    'Aspetto il permesso di chi stai per registrare…',
  'Waiting for them to answer…': 'Aspetto che risponda…',
  'Want the app in a language that is not listed? Download the sheet, write your translation in the column next to each phrase, and leave the file in the server’s «lingue» folder. Nothing to compile, no new version to wait for.':
    'Vuoi l’app in una lingua che non c’e’? Scarica il foglio, scrivi la traduzione nella colonna accanto a ogni frase, e lascia il file nella cartella «lingue» del server. Niente da compilare, nessuna versione da aspettare.',
  'wants to record {cosa}. The file stays on their computer, it does not go through the server, and the recording stops if you withdraw permission.':
    'vuole registrare {cosa}. Il file resta sul suo computer, non passa dal server, e la registrazione si ferma se ritiri il permesso.',
  'wants to talk to you privately, while staying in the call. You both keep hearing everything said in here; your microphones, though, only go to each other, and to everyone else you show as muted.':
    'vuole parlarti a parte, restando in chiamata. Continuate a sentire tutto quello che si dice qui dentro; il vostro microfono pero’ va solo all’altro, e per gli altri risultate col microfono chiuso.',
  'Watch a YouTube video together.': 'Guardate un video di YouTube insieme.',
  'Watch and listen': 'Guarda e ascolta',
  'Watch and listen together': 'Guarda e ascolta insieme',
  'Watch together': 'Guarda insieme',
  'Watch together ended': 'Guarda insieme finito',
  'Watch together started': 'Guarda insieme iniziato',
  'Weak connection': 'Connessione debole',
  'Web images': 'Immagini web',
  'Web search': 'Ricerca web',
  'Web search through AI': 'Ricerca web tramite AI',
  'Welcome back.': 'Bentornato.',
  'What': 'Cosa',
  'What can and cannot be done in here. Newcomers read them, and they stay available.':
    'Cosa si puo’ fare qui dentro e cosa no. Le legge chi entra, e restano consultabili.',
  'What can be listened to together': 'Cosa si puo’ ascoltare insieme',
  'What comes in from other people, and where it comes out.':
    'Quello che arriva dagli altri, e da dove esce.',
  'What goes out with a share. It is a separate track from your microphone: muting one never touches the other, and nothing on this page about the voice applies to it.':
    'Cio’ che esce con una condivisione. E’ una traccia separata dal microfono: spegnere l’uno non tocca mai l’altra, e niente di cio’ che in questa pagina riguarda la voce vale per lei.',
  'What else it can do': 'Cosa puo’ fare in piu’',
  'What gets taken is': 'Si prendono',
  'What has to happen before a call can be recorded. The server keeps the log of who recorded what anyway, and it cannot be turned off.':
    'Cosa deve succedere prima che una chiamata possa essere registrata. Il registro di chi ha registrato cosa lo tiene il server comunque, e non si spegne.',
  'What I am hearing': 'Cosa sto sentendo',
  'What is offered': 'Cosa si offre',
  'What is wrong': 'Cosa non va',
  'What it is called': 'Come si chiama',
  'What kind': 'Che tipo',
  'What other people see instead of your video. It is a choice about how you show yourself, so it applies to everyone in the room and not just to you.':
    'Cosa vedono gli altri al posto del video. E’ una scelta su come ti fai vedere, quindi vale per tutti quelli in stanza e non solo per te.',
  'What they will be able to do': 'Cosa potra’ fare',
  'What this place is called, and what it is for.':
    'Come si chiama questo posto, e cosa ci si fa.',
  'What to do when colour alone is not enough to tell things apart.':
    'Cosa fare quando il colore da solo non basta a distinguere le cose.',
  'What to drop first': 'Cosa lasciar cadere per primo',
  'What to record': 'Cosa registrare',
  'What whoever joins gets before choosing anything. Everyone can change it from the menu next to the server name.':
    'Cosa riceve chi entra e non ha ancora scelto niente. Ognuno puo’ cambiarla dal menu accanto al nome del server.',
  'What you put here stays in your own settings: it is saved by pressing «Connect» and stays there, without being sent to anyone else. None of the other members see it, and nothing changes for them.':
    'Quello che metti qui resta nelle tue impostazioni: si salva premendo «Collega» e ci rimane, senza mandarlo a nessun altro. Nessuno degli altri iscritti lo vede, e non cambia niente per loro.',
  'What you write here applies to every channel inside the category, and single channels can still change it.':
    'Cio’ che si scrive qui vale per tutti i canali dentro alla categoria, e i singoli canali possono ancora cambiarlo.',
  'What you write here wins over the category that contains it.':
    'Cio’ che si scrive qui vince sulla categoria che lo contiene.',
  'wheel to zoom — click to point — icon at the bottom right for the foreground':
    'rotella per ingrandire · clic per indicare · icona in basso a destra per la sovraimpressione',
  'When': 'Quando',
  'When bandwidth is not enough': 'Quando la banda non basta',
  'When someone joins a voice channel': 'Quando qualcuno entra in un canale vocale',
  'When switching straight from one voice channel to another, the new channel always starts with microphone and camera off. It does not change the chosen devices or plain browsing between text channels.':
    'Nel passaggio diretto fra due canali vocali, il nuovo canale parte sempre con microfono e videocamera spenti. Non cambia i dispositivi scelti ne’ la semplice navigazione fra canali testuali.',
  'When the camera is off': 'Quando la camera e’ spenta',
  'Where': 'Dove',
  'Where the music plays': 'Dove suona la musica',
  'Where the service is, and which key you introduce yourself with. Without these the rest does not start.':
    'Dove sta il servizio, e con quale chiave ci si presenta. Senza questi il resto non parte.',
  'Where the tiles go when one of them is in the foreground.':
    'Come si mettono i riquadri quando uno e’ in sovraimpressione.',
  'Where they went': 'Dove sono andate',
  'Which server are you connecting to?': 'A quale server ti colleghi?',
  'Whisper — close': 'Sussurro — chiudi',
  'Whisper to {nome}': 'Sussurra a {nome}',
  'Who': 'Chi',
  'Who brings the key': 'Chi porta la chiave',
  'Who can add sounds': 'Chi puo’ mettere i suoni',
  'Who can record, and on what terms': 'Chi puo’ registrare, e a quali condizioni',
  'Who can see {nome}': 'Chi puo’ vedere {nome}',
  'Who has it': 'Chi ce l’ha',
  'Who is here, and with which roles.': 'Chi c’e’, e con quali ruoli.',
  'Who is in the call': 'Chi c’e’ in chiamata',
  'who is to be moderated is needed': 'serve chi va moderato',
  'Who put in how many hours': 'Chi ha fatto quante ore',
  'Who recorded a call in this space, and under what conditions it started.':
    'Chi ha registrato una chiamata in questo spazio, e in che condizioni ha cominciato.',
  'Who shows up. With «only whoever is speaking» the overlay is empty when nobody speaks, and takes up no screen at all.':
    'Chi compare. Con «solo chi parla» l’overlay e’ vuoto quando nessuno parla, e non occupa niente sullo schermo.',
  'Who they come from': 'Da chi arrivano',
  'who with is needed': 'serve con chi',
  'Whoever administers the server gives it to you. It works once.':
    'Te lo da’ chi amministra il server. Vale una volta sola.',
  'Whoever comes in with this code gets it straight away.':
    'Chi entra con questo codice lo riceve subito.',
  'Whoever does not have one goes without': 'Chi non ce l’ha resta senza',
  'Whoever does not have one uses the server’s': 'Chi non ce l’ha usa quella del server',
  'Whoever had it loses the permissions it granted, straight away. The exceptions written for this role on categories and channels go with it.':
    'Chi ce l’aveva perde i permessi che dava, subito. Le eccezioni scritte per questo ruolo su categorie e canali spariscono con lui.',
  'Whoever holds one gets into this server and picks their own username and password. Without one, nobody gets in.':
    'Chi ce l’ha entra in questo server e si sceglie nome utente e password. Senza, non entra nessuno.',
  'Whoever is watching can mark a spot on your share, and you see it appear on the real monitor. Turn it off and it goes back to being something to look at, nothing more.':
    'Chi guarda puo’ segnare un punto sulla tua condivisione, e te lo vedi comparire sul monitor vero. Togliendola, resta una cosa da guardare e basta.',
  'When sharing': 'Quando condividi',
  'whoever leads must be able to see this channel': 'chi guida deve poter vedere questo canale',
  'Whoever receives it becomes Admin and cannot be kicked. You stay Admin, but from then on the permissions can stop you like everyone else.':
    'Chi la riceve diventa Admin e non potra’ essere cacciato. Tu resti Admin, ma da quel momento potrai essere fermato dai permessi come tutti gli altri.',
  'Whoever says they are coming shows up below.': 'Chi dice di esserci compare qui sotto.',
  'Whoever wants their own connects it from «{dove}», in their own settings.':
    'Chi vuole la sua la collega da «{dove}», nelle proprie impostazioni.',
  'whose share it is is needed': 'serve di chi e’ la condivisione',
  'Width and height as you like — the drawing adapts. The background is already transparent: no chroma key needed.':
    'Larghezza e altezza a piacere — il disegno si adatta. Il fondo e’ gia’ trasparente: non serve nessun chroma key.',
  'Width of «{suono}»': 'Larghezza della «{suono}»',
  'Windows default': 'Predefinito di Windows',
  'Windows defaults': 'Predefiniti di Windows',
  'Windows did not give permission to use the microphone or camera. It is fixed in Settings > Privacy.':
    'Windows non ha dato il permesso di usare microfono o camera. Si sistema in Impostazioni > Privacy.',
  'Windows does not offer encryption right now, and I will not write down in plain text a token that opens your rooms. Try again after signing in again: for this session the app works anyway, but next time it opens it will ask you for the code.':
    'Windows non offre la cifratura in questo momento, e un token che apre le tue stanze in chiaro non lo scrivo. Riprova dopo aver rifatto l’accesso: per questa sessione l’app funziona lo stesso, ma alla prossima apertura ti richiedera’ il codice.',
  'Windows returned no screens.': 'Windows non ha restituito nessuno schermo.',
  'With a role': 'Con un ruolo',
  'with no limit on people': 'senza limite di persone',
  'with the microphone off': 'a microfono spento',
  'With the speakers on this howls: it is a microphone hearing itself.':
    'Con le casse accese questo fischia: e’ un microfono che si risente da solo.',
  'With these settings nothing shows until someone speaks.':
    'Con queste impostazioni non si vede niente finche’ qualcuno non parla.',
  'With this key you have:': 'Con questa chiave hai:',
  'With this palette the lowest contrast is {valore} to 1, below the minimum that makes even large text readable. It can be applied anyway — and then background and text touched up by hand below — but know that you are starting from a theme where something cannot be read.':
    'Con questa tavolozza il contrasto piu’ basso e’ {valore} a 1, sotto il minimo che rende leggibile anche solo il testo grande. Si puo’ applicare lo stesso — e poi ritoccare a mano fondo e testo qui sotto — ma sappi che stai partendo da un tema in cui qualcosa non si legge.',
  'with your voice': 'con la voce',
  'Withdraw consent: from here on you are no longer in the file':
    'Togli il consenso: da qui in avanti non sei piu’ nel file',
  'without anything coming out': 'senza che uscisse niente',
  'Without it all of the AI is off, transcription included: it is the first thing the server looks at. With a home service that does not ask for authentication, write something anyway, for example «locale».':
    'Senza questa e’ spento tutto l’AI, trascrizione compresa: e’ la prima cosa che il server guarda. Con un servizio in casa che non chiede autenticazione scrivi comunque qualcosa, per esempio «locale».',
  'Work': 'Lavoro',
  'Workshop': 'Officina',
  'Write in #{canale}': 'Scrivi in #{canale}',
  'Write something: it stays, and they will read it later too.':
    'Scrivi qualcosa: resta, e lo leggeranno anche dopo.',
  "Write this week's file": 'Scrivi il file di questa settimana',
  'Write to a friend': 'Scrivi a un amico',
  'written here, not on the server yet': 'scritto qui, non ancora sul server',
  'written:': 'scritto:',
  'Wrote to you': 'Ti ha scritto',
  'you': 'tu',
  'You already have a conversation open with every one of your friends.':
    'Con tutti i tuoi amici hai gia’ una conversazione aperta.',
  'you are alone here': 'sei solo qui',
  'you are already in a call': 'sei gia’ in una chiamata',
  'You are already watching two: close one to open this':
    'Ne stai gia’ guardando due: chiudine una per aprire questa',
  'You are already whispering with someone else': 'Stai gia’ sussurrando con un altro',
  'You are in {qui}. To join {la} you have to leave: you cannot be in two rooms at once, and whoever is left will see you go.':
    'Sei in {qui}. Per entrare in {la} devi uscire da li’: in due stanze insieme non si puo’ stare, e chi c’e’ rimasto ti vedra’ uscire.',
  'You are in a voice room: restarting would end the call.':
    'Sei in una stanza vocale: il riavvio chiuderebbe la chiamata.',
  'You are listening': 'Stai ascoltando',
  'You are not in a call. Join a voice channel and this list fills itself.':
    'Non sei in nessuna chiamata. Entra in un canale vocale e questa lista si riempie da sola.',
  'you are not in this space': 'non sei in questo spazio',
  'You are on the latest version.': 'Sei all’ultima versione.',
  'You are sharing': 'Stai condividendo',
  'You are sharing: open the choice of what to show again':
    'Stai condividendo: apri di nuovo la scelta di cosa mostrare',
  'you are the one who asked': 'sei tu ad aver chiesto',
  'you are the owner of this space: hand ownership to someone else, or delete it':
    'sei il proprietario di questo spazio: passa la proprieta’ a qualcun altro, oppure eliminalo',
  'You are using the web version. It works, but the installed app can also send system audio along with your screen, and it keeps the token encrypted instead of in browser storage.':
    'Stai usando la versione web. Funziona, ma l’app installata sa mandare anche l’audio di sistema insieme allo schermo, e tiene il token cifrato invece che nella memoria del browser.',
  'You are using version {versione}.': 'Stai usando la versione {versione}.',
  'You are watching two: close one': 'Ne stai guardando due: chiudine una',
  'You came in': 'Sei entrato',
  'you can only edit your own messages': 'si possono modificare solo i propri messaggi',
  'You can only hand ownership to a member who is also a friend of yours.':
    'Puoi passare la proprieta’ soltanto a un membro che sia anche un tuo amico.',
  'you can only listen': 'puoi solo ascoltare',
  'You can only watch here: whoever runs the session moves the video':
    'Qui puoi solo guardare: sposta il video chi comanda la sessione',
  'You can see this code now and never again.': 'Questo codice si vede adesso e mai piu’.',
  'you can test «chat» or «transcription»': 'si puo’ provare «chat» o «trascrizione»',
  'you can test «chat», «transcription» or «mail»':
    'si puo’ provare «chat», «trascrizione» o «posta»',
  'You can watch here: the controls belong to whoever may share.':
    'Qui puoi guardare: i comandi sono di chi ha il permesso di condividere.',
  'you cannot answer the call you started': 'non puoi rispondere alla chiamata che hai avviato',
  'you cannot attach a role to an invite': 'non puoi allegare un ruolo a un invito',
  'you cannot become friends with yourself': 'non si diventa amici di se stessi',
  'you cannot cancel someone else’s invite': 'non puoi annullare l’invito di un altro',
  'you cannot change who leads': 'non puoi cambiare chi guida',
  'you cannot close this session': 'non puoi chiudere questa sessione',
  'you cannot delete other people’s messages': 'non puoi eliminare i messaggi degli altri',
  'you cannot delete this channel': 'non puoi eliminare questo canale',
  'you cannot delete this event': 'non puoi eliminare questo evento',
  'you cannot do it to yourself': 'non puoi farlo a te stesso',
  'you cannot edit this channel': 'non puoi modificare questo canale',
  'you cannot edit this event': 'non puoi modificare questo evento',
  'You cannot give a permission you do not have': 'Non puoi dare un permesso che non hai',
  'you cannot give permissions you do not have: {permessi}':
    'non puoi dare permessi che non hai: {permessi}',
  'you cannot join this voice channel': 'non puoi entrare in questo canale vocale',
  'you cannot moderate this voice channel': 'non puoi moderare questo canale vocale',
  'you cannot move {nome}': 'non puoi spostare {nome}',
  'you cannot open a shared session here': 'non puoi aprire una sessione condivisa qui',
  'you cannot pin messages in this channel': 'non puoi fissare i messaggi di questo canale',
  'you cannot remove what someone else added': 'non puoi togliere cio’ che ha messo un altro',
  'you cannot reorder the categories': 'non puoi riordinare le categorie',
  'you cannot reorder the queue': 'non puoi riordinare la coda',
  'you cannot whisper to yourself': 'non si sussurra da soli',
  'you cannot write in this channel': 'non puoi scrivere in questo canale',
  'you cannot write to yourself': 'non si scrive a se stessi',
  'you do not have the "{permesso}" permission here': 'non hai il permesso "{permesso}" qui',
  'You have {versione}.': 'Tu hai la {versione}.',
  'you have already uploaded {quanti} sounds here: remove one':
    'hai gia’ caricato {quanti} suoni qui: togline uno',
  'you have been banned from this space': 'sei stato bandito da questo spazio',
  'you have done {quante} more': 'ne hai fatte {quante} in piu’',
  'You have no friends to call yet. You add them from the friends icon in the left bar.':
    'Non hai ancora nessun amico da chiamare. Si aggiungono dall’icona degli amici nella barra a sinistra.',
  'You have no friends yet: you write to people who have accepted you.':
    'Non hai ancora amici: si scrive a chi ti ha accettato.',
  'You joined the same room from another window.':
    'Sei entrato nella stessa stanza da un’altra finestra.',
  'You left': 'Sei uscito',
  'You left it at {x}, {y}.': 'L’hai lasciato a {x}, {y}.',
  'you must actually be in the voice channel to request Auto Writer':
    'devi essere realmente nel canale vocale per chiedere Auto Writer',
  'You muted them': 'L’hai zittito tu',
  'You need Spotify open on a device, because the commands act on it.':
    'Serve avere Spotify aperto su un dispositivo, perche’ i comandi agiscono su quello.',
  'you need to administer this space': 'serve amministrare questo spazio',
  'you need to be an admin of this space': 'serve essere admin di questo spazio',
  'you need to be inside to invite': 'per invitare bisogna essere dentro',
  'you need to say whether to impose or lift': 'serve dire se imporre o togliere',
  'you were not among the participants asked to consent':
    'non eri fra i partecipanti chiamati a consentire',
  'Your account was born before passwords existed. Pick one now: from here on you will get in from any device without having to be invited again.':
    'Il tuo account e’ nato prima che esistessero le password. Sceglile adesso: da qui in poi entrerai da qualunque dispositivo senza doverti far rifare un invito.',
  'Your domain’s, or a sending service’s. A NAS that sends mail on its own almost always ends up in spam: better to lean on whoever already handles your mail.':
    'Quello del tuo dominio, o di un servizio di invio. Un NAS che spedisce per conto proprio finisce quasi sempre nello spam: conviene appoggiarsi a chi tiene gia’ la tua posta.',
  'Your library': 'La tua biblioteca',
  'Your microphone: which one, and how loud it comes out of you.':
    'Il tuo microfono: quale, e quanto forte esce da te.',
  'Your password': 'La tua password',
  'Your profile': 'Il tuo profilo',
  'Your session is no longer valid: it may have expired, or been revoked from another device.':
    'La sessione non vale piu’: puo’ essere scaduta, oppure e’ stata revocata da un altro dispositivo.',
  "Your voice is going into the file, which stays on the recorder's computer. Withdraw consent and you stop being recorded from that moment — what is already written stays written.":
    'La tua voce sta entrando nel file, che resta sul computer di chi registra. Togliendo il consenso smetti di essere registrato da quel momento — cio’ che e’ gia’ stato scritto ci resta.',
  'Your voice is not in the file: it goes in when you switch it on, and not before. The microphone of whoever agreed can still pick you up, though, if you are in the same room.':
    'La tua voce non e’ nel file: ci entra quando accendi l’interruttore, e non prima. Il microfono di chi ha acconsentito puo’ comunque prenderti, se siete nella stessa stanza.',
  'yours': 'tuoi',
  'YouTube': 'YouTube',
  'YouTube cannot play this video (error {codice}).':
    'YouTube non riesce a riprodurre questo video (errore {codice}).',
  'YouTube did not answer. Check the connection or any DNS filters and try again.':
    'YouTube non ha risposto. Controlla la connessione o eventuali filtri DNS e prova di nuovo.',
  'YouTube refused the player (error {codice}).':
    'YouTube ha rifiutato il player (errore {codice}).',
  'Zoom': 'Zoom',
  'Zoom 100%': 'Zoom 100%',
  "“Listen to this device” is on for {nome} in Windows sound settings: your microphone can end up in the shared audio, and everyone would hear you twice. Turn it off if they do.": "«Ascolta questo dispositivo» è attivo per {nome} nelle impostazioni audio di Windows: il tuo microfono può finire nell’audio condiviso, e tutti ti sentirebbero due volte. Disattivalo se succede.",
  "{nome} is playing sound: if it sends your microphone to the speakers, it ends up in the shared audio and everyone will hear you twice.": "{nome} sta riproducendo audio: se manda il tuo microfono alle casse, finisce nell’audio condiviso e tutti ti sentiranno due volte.",
  "A small neural network (RNNoise) cleans the voice before it leaves: it also removes the noises that come and go, like typing. If it cannot start, the standard filter takes over.": "Una piccola rete neurale (RNNoise) pulisce la voce prima che parta: toglie anche i rumori che vanno e vengono, come la tastiera. Se non riesce a partire, subentra il filtro standard.",
  "Automatic": "Automatica",
  "Changes apply right away, even during a call.": "Le modifiche valgono subito, anche durante una chiamata.",
  "Deafen is on: the microphone will turn on when you turn deafen off.": "La sordina è attiva: il microfono si accenderà quando la togli.",
  "noise removed by AI": "rumore tolto dall’IA",
  "Noise suppression": "Soppressione del rumore",
  "noise suppressor (RNNoise) could not start: using the standard filter": "il soppressore del rumore (RNNoise) non è partito: si usa il filtro standard",
  "Nothing removed: the microphone as it is. For instruments, or for a microphone that is already clean.": "Non si toglie niente: il microfono così com’è. Per gli strumenti, o per un microfono già pulito.",
  "Standard": "Standard",
  "Strong (AI)": "Forte (IA)",
  "System audio is already being shared by another share.": "L’audio di sistema è già condiviso da un’altra condivisione.",
  "The audio of this application is already being shared by another share.": "L’audio di questa applicazione è già condiviso da un’altra condivisione.",
  "The browser filter: good on steady noise such as fans and hiss, it lets typing and clicks through.": "Il filtro del browser: bravo sui rumori costanti come ventole e soffio, lascia passare tastiera e clic.",
  "The microphone is not open in the call, so there is nothing to whisper with.": "Il microfono non è aperto nella chiamata, quindi non c’è niente con cui sussurrare.",
  "The mode decides: off right now, because a filter built for voices takes an instrument for noise.": "Decide il modo: adesso spenta, perché un filtro fatto per le voci scambia uno strumento per rumore.",
  "The mode decides: strong right now. It removes keyboard, mouse, fans and voices in the background, and leaves yours.": "Decide il modo: adesso forte. Toglie tastiera, mouse, ventole e voci in sottofondo, e lascia la tua.",
  "This browser cannot leave the call out of the whole screen’s sound, and sending it would make everyone hear themselves. The screen is shared without sound: share a tab or a window to send its audio.": "Questo browser non sa togliere la chiamata dall’audio dello schermo intero, e mandarlo farebbe sentire a tutti la propria voce. Lo schermo viene condiviso senza suono: condividi una scheda o una finestra per mandarne l’audio.",
  "This share goes out without sound: you are already sharing the sound of a whole screen, and a second one would send it twice.": "Questa condivisione parte senza audio: stai già condividendo l’audio di uno schermo intero, e una seconda lo manderebbe due volte.",
  "You are already sharing the sound of a whole screen. Stop that share first: two would send the same sound twice.": "Stai già condividendo l’audio di uno schermo intero. Ferma prima quella condivisione: due manderebbero lo stesso suono due volte.",
  "microphone could not be connected at 48 kHz: reopening at the native rate with the standard filter": "il microfono non si collega a 48 kHz: si riapre alla frequenza nativa con il filtro standard",
  "microphone disconnected: switching to the system default": "microfono scollegato: si passa a quello predefinito di sistema",
  "the system default microphone could not be opened either": "non si è potuto aprire nemmeno il microfono predefinito di sistema",
  'Server': 'Server',
  'Who is in charge, and how far.': 'Chi comanda, e fin dove.',
  'Administer the server': 'Amministra il server',
  'Grants everything else. It is the one permission that is hard to take back.': 'Dà tutto il resto. È il permesso da cui si torna indietro con difficoltà.',
  'Edit the settings': 'Modifica le impostazioni',
  'Name, icon, description, rules and preferences.': 'Nome, icona, descrizione, regole e preferenze.',
  'Manage roles': 'Gestisce i ruoli',
  'Create roles and assign them.': 'Crea ruoli e li assegna.',
  'Manage permissions': 'Gestisce i permessi',
  'The exceptions on categories and channels.': 'Le eccezioni su categorie e canali.',
  'Manage members': 'Gestisce i membri',
  'Add people to the space.': 'Aggiunge persone allo spazio.',
  'Kick members': 'Caccia i membri',
  'They are put out, and can come back.': 'Li mette fuori: possono rientrare.',
  'Ban members': 'Bandisce i membri',
  'They are put out, and cannot come back.': 'Li mette fuori e non rientrano.',
  'Create invites': 'Crea inviti',
  'Generate the codes that let other people in.': 'Genera i codici per far entrare altre persone.',
  'Who can change the shape of the column on the left.': 'Chi può cambiare la forma della colonna a sinistra.',
  'Create categories': 'Crea categorie',
  'Edit categories': 'Modifica categorie',
  'Rename and reorder.': 'Rinomina e riordina.',
  'Delete categories': 'Elimina categorie',
  'The channels inside stay.': 'I canali dentro restano.',
  'Create text channels': 'Crea canali di testo',
  'Edit text channels': 'Modifica canali di testo',
  'Delete text channels': 'Elimina canali di testo',
  'Create voice channels': 'Crea canali vocali',
  'Edit voice channels': 'Modifica canali vocali',
  'Delete voice channels': 'Elimina canali vocali',
  'They can be changed channel by channel.': 'Si possono cambiare canale per canale.',
  'See the channel': 'Vede il canale',
  'Without it that channel does not exist: it is not listed, does not open, and no search finds it.': 'Senza, quel canale non esiste: non compare, non si apre, non si trova cercando.',
  'Send messages': 'Scrive messaggi',
  'Pin messages': 'Fissa i messaggi',
  'Keep the things that must stay within reach at the top of the channel.': 'Mette in cima al canale le cose che devono restare a portata di mano.',
  'These too can be changed channel by channel.': 'Anche questi si possono cambiare canale per canale.',
  'Join voice channels': 'Entra nei vocali',
  'Speak': 'Parla',
  'Without it, you join and listen.': 'Senza, si entra e si ascolta.',
  'Screen, camera, and the sessions to watch together.': 'Schermo, camera, e le sessioni da guardare insieme.',
  'Stream': 'Condivide',
  'Mute other people': 'Zittisce gli altri',
  'Deafen other people': 'Assorda gli altri',
  'Moderate voice': 'Modera il vocale',
  'Remove from the room whoever is inside.': 'Caccia dalla stanza chi ci sta dentro.',
  'The calendar of the space.': 'L’agenda dello spazio.',
  'Create events': 'Crea eventi',
  'And edit their own.': 'E modifica i propri.',
  'Manage events': 'Gestisce gli eventi',
  'Including the ones made by others.': 'Anche quelli degli altri.',
  'Code and text': 'Codice e testo',
  'Native resolution, sharpness above everything. For actually reading what is written.': 'Risoluzione nativa, nitidezza sopra a tutto. Per leggere davvero quello che c’è scritto.',
  'Games and motion': 'Gioco e movimento',
  '1440p at 60, encoded by the graphics card. Smooth, and it does not heat the processor.': '1440p a 60, codificato dalla scheda video. Fluido, e non scalda il processore.',
  'No compromises': 'Senza compromessi',
  '4K at 60 frames, 50 Mbit/s. It wants a serious upload and a processor that keeps up.': '4K a 60 fotogrammi, 50 Mbit/s. Vuole una linea in salita seria e un processore che tenga.',
  'Slow line': 'Linea lenta',
  '1080p30 at 4 Mbit/s. For a phone hotspot, or a laptop that struggles.': '1080p30 a 4 Mbit/s. Per l’hotspot del telefono, o per un portatile che soffre.',
  'Background': 'Fondo',
  'The black under everything: the room, the columns, the pages.': 'Il nero sotto a tutto: la sala, le colonne, le pagine.',
  'Panel background': 'Fondo dei pannelli',
  'Settings, menus, the call panel.': 'Impostazioni, menu, il pannello della chiamata.',
  'Raised background': 'Fondo sollevato',
  'The row under the pointer, the open section, the fields.': 'La riga sotto al cursore, la sezione aperta, i campi.',
  'Borders': 'Bordi',
  'The lines between one thing and the next, and the scroll bars.': 'I fili fra una cosa e l’altra, e le barre di scorrimento.',
  'What is actually read: messages, names, titles.': 'Quello che si legge davvero: messaggi, nomi, titoli.',
  'Secondary text': 'Testo secondario',
  'Labels, and the explanations under the controls.': 'Etichette e spiegazioni sotto ai comandi.',
  'Faint text': 'Testo smorto',
  'Times, counts, what is there but is not read.': 'Orari, conteggi, ciò che c’è ma non si legge.',
  'Accent colour': 'Colore vivo',
  'The main button, the links, the open space.': 'Il pulsante principale, i link, lo spazio aperto.',
  'Accent on hover': 'Vivo al passaggio',
  'The same, under the pointer. Lighter on a dark background, darker on a light one.': 'Lo stesso, sotto al cursore. Più chiaro su fondo scuro, più scuro su fondo chiaro.',
  'Green': 'Verde',
  'The call in progress, who is online, what went well.': 'La chiamata in corso, chi è online, ciò che è andato bene.',
  'Amber': 'Ambra',
  'The unsteady line, the warnings that stop nothing.': 'La linea che balla, gli avvisi che non fermano niente.',
  'Red': 'Rosso',
  'Leave, delete, the microphone off, the errors.': 'Esci, elimina, il microfono spento, gli errori.',
  'Deny': 'Nega',
  'Members': 'Membri',
  'light': 'chiaro',
  'dark': 'scuro',
  'Small': 'Piccolo',
  'Medium': 'Medio',
  'Large': 'Grande',
  'native': 'nativa',
  'muted': 'muto',
  '1 error': '1 errore',
  '{quanti} errors': '{quanti} errori',
  '1 warning': '1 avviso',
  '{quanti} warnings': '{quanti} avvisi',
  'none': 'nessuno',
  'You': 'Tu',
  'I could not start the audio capture.': 'Non sono riuscito ad avviare la cattura dell’audio.',
  'No window to send the audio to.': 'Non c’è nessuna finestra a cui mandare l’audio.',
  'Per-application capture is not available.': 'La cattura per singola applicazione non è disponibile.',
  'PulseTalk’s own audio cannot be shared.': 'L’audio di PulseTalk non si può condividere.',
  'The application audio capture stopped.': 'La cattura dell’audio dell’applicazione si è fermata.',
  'The audio capture closed straight away.': 'La cattura dell’audio si è chiusa subito.',
  'The audio capture did not start.': 'La cattura dell’audio non è partita.',
  // Le frasi che su Windows nominano Windows, dette per il Mac.
  'System default': 'Predefinito di sistema',
  'System defaults': 'Predefiniti di sistema',
  'Open at login': 'Apri all’accesso',
  'Left Command': 'Command sinistro',
  'Right Command': 'Command destro',
  '{nome} does not respond: the system default is running in its place. The choice stays saved — plug it back in and it goes back to how it was.': '{nome} non risponde: al suo posto sta andando il predefinito di sistema. La scelta resta salvata — ricollegandolo, torna com’era.',
  '{nomi} do not respond: the system defaults are running in their place. The choices stay saved — plug them back in and they go back to how they were.': '{nomi} non rispondono: al loro posto stanno andando i predefiniti di sistema. Le scelte restano salvate — ricollegandoli, tornano come erano.',
  'The macOS keychain is not available right now, and I will not write down in plain text a token that opens your rooms. For this session the app works anyway, but next time it opens it will ask you for the code.': 'Il portachiavi di macOS non è disponibile in questo momento, e un token che apre le tue stanze in chiaro non lo scrivo. Per questa sessione l’app funziona lo stesso, ma alla prossima apertura ti chiederà il codice.',
  'On, you join talking. Off, the microphone is still prepared but stays muted: nothing goes out, and at the first click you talk without waiting for the device to open.': 'Acceso, si entra parlando. Spento, il microfono viene comunque preparato ma resta zittito: fuori non esce niente, e al primo clic si parla senza aspettare che il dispositivo si apra.',
  'macOS did not give permission to use the microphone or camera. Turn on PulseTalk in System Settings > Privacy & Security, then reopen it.': 'macOS non ha dato il permesso di usare microfono o camera. Attiva PulseTalk in Impostazioni di Sistema > Privacy e sicurezza, poi riaprilo.',
  'macOS does not let PulseTalk see the screen. Turn it on in System Settings > Privacy & Security > Screen Recording, then quit PulseTalk and reopen it.': 'macOS non lascia vedere lo schermo a PulseTalk. Attivalo in Impostazioni di Sistema > Privacy e sicurezza > Registrazione schermo, poi esci da PulseTalk e riaprilo.',
  'On Mac the share goes out without sound: only the picture is sent.': 'Su Mac la condivisione parte senza suono: si manda solo l’immagine.',
  'The Mac app does not update by itself yet. Download {versione} and replace PulseTalk in Applications.': 'L’app per Mac non si aggiorna ancora da sola. Scarica la {versione} e sostituisci PulseTalk in Applicazioni.',
  'The Mac app does not update by itself yet: download the new version and replace PulseTalk in Applications.': 'L’app per Mac non si aggiorna ancora da sola: scarica la versione nuova e sostituisci PulseTalk in Applicazioni.'
}

export default it

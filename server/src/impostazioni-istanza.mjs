// impostazioni-istanza.mjs - le chiavi dei servizi esterni, scrivibili da dentro.
//
// Prima l'unico modo di collegare OpenAI, Tenor o Spotify era entrare sul NAS,
// modificare il file d'ambiente del container e ricrearlo. Funziona, ma vuol
// dire che l'unica persona che puo' accendere una funzione e' quella seduta
// davanti a una sessione SSH — e quella persona spesso e' la stessa che si
// trova davanti al pulsante spento nell'applicazione, senza modo di agirci.
//
// Da qui si scrivono nel database e valgono subito. Non tutte, pero': quello
// che si puo' cambiare da un modulo web e' *soltanto* cio' che, sbagliato,
// spegne una funzione facoltativa. Le chiavi della SFU, il segreto dei gettoni,
// le cartelle e i domini restano fuori — un campo sbagliato li' chiude fuori
// tutti, chi lo ha scritto compreso, e l'unico rimedio sarebbe proprio la
// sessione SSH che questo pannello esiste per evitare.
//
// Il catalogo ha due livelli, e non e' decorazione. La **categoria** e' una
// funzione intera — l'AI, le GIF, la musica — ed e' l'unita' che si accende o
// si spegne; il **gruppo** e' la manciata di campi che si compilano insieme.
// Un elenco piatto di sedici campi si legge una volta e poi si scorre a caso:
// "indirizzo del servizio" e "modello di chat" sono due domande diverse, e
// messe una sotto l'altra sembrano la stessa cosa scritta in due righe.
import { frase } from './frasi.mjs';

/**
 * Le chiavi si chiamano come le variabili d'ambiente.
 *
 * Volutamente: chi guarda il pannello e chi guarda il docker-compose devono
 * leggere lo stesso nome. Un vocabolario parallelo — `aiApiKey` di qua,
 * `TALK_AI_API_KEY` di la' — costringe a tenere in testa una tabella di
 * traduzione ogni volta che qualcosa non va.
 *
 * `segreta` non cambia come si scrive il valore: cambia se torna indietro.
 * Una chiave scritta qui non si rilegge mai piu' in chiaro, come i codici
 * d'invito — al suo posto il pannello riceve le ultime quattro cifre, che
 * bastano a riconoscere *quale* chiave c'e' senza consegnarla a chi guarda lo
 * schermo alle spalle.
 *
 * `gruppo: null` vuol dire che il campo esiste, si scrive e si valida come
 * tutti gli altri, ma non compare in mezzo a loro: e' l'interruttore in testa
 * a una categoria, e il pannello lo pesca per nome.
 *
 * `tipo: 'numero'` porta con se' `min`, `max` e `passo`, piu' `unita` e
 * `fattore`. I primi tre sono nell'unita' in cui la gente pensa, non in quella
 * in cui la variabile e' scritta: `fattore` e' il ponte fra le due — 50 nel
 * modulo, 50000000 nell'ambiente. Il valore che viaggia e quello che finisce
 * in tabella restano quelli della variabile, sempre; a convertire e' solo il
 * pannello, un momento prima di mostrarlo e un momento dopo averlo raccolto.
 *
 * `min` e `max` non ripetono per pigrizia i limiti di `leggiConfig`: sono piu'
 * stretti, e devono esserlo. L'ambiente puo' spingersi oltre — chi ha una
 * sessione SSH sa cosa sta facendo e se lo assume — mentre da qui si tocca il
 * server dal divano, e un campo che accetta un 4K a 300 Mbit/s su una linea
 * che ne regge 20 non e' liberta': e' una serata passata a chiedersi perche'
 * le condivisioni saltano.
 */
export const CAMPI_ISTANZA = [
  // -- La posta: dove ci si appoggia ----------------------------------------
  {
    chiave: 'TALK_SMTP_HOST',
    gruppo: 'posta-server',
    etichetta: frase('Server address'),
    aiuto:
      frase('The SMTP server to deliver to. Without it mail is off, and with it address confirmation and password recovery.'),
    tipo: 'testo',
    esempio: 'smtp.dominio.it',
  },
  {
    chiave: 'TALK_SMTP_PORTA',
    gruppo: 'posta-server',
    etichetta: frase('Port'),
    aiuto:
      frase('587 is the normal one: it starts in plain text and moves to TLS as soon as the server offers it. Use 465 only with the switch below turned on.'),
    tipo: 'testo',
    esempio: '587',
  },
  {
    chiave: 'TALK_SMTP_TLS',
    gruppo: 'posta-server',
    etichetta: frase('Encrypted from the first byte (port 465)'),
    aiuto:
      frase('On only for port 465, where the channel is encrypted from the start. On 587 leave it off: the switch to TLS happens anyway, a moment later, and turning it on here would make the connection fail.'),
    tipo: 'interruttore',
  },
  {
    chiave: 'TALK_SMTP_UTENTE',
    gruppo: 'posta-server',
    etichetta: frase('User'),
    aiuto: frase('Usually it is the mailbox itself. Leave it empty only for a server that does not ask you to authenticate.'),
    tipo: 'testo',
    esempio: 'talk@dominio.it',
  },
  {
    chiave: 'TALK_SMTP_PASSWORD',
    gruppo: 'posta-server',
    etichetta: frase('Password'),
    aiuto:
      frase('The mailbox’s one. If your service offers them, use an app-specific password instead of the account’s: it can be revoked on its own without touching the rest.'),
    tipo: 'testo',
    segreta: true,
  },

  // -- La posta: da chi arrivano --------------------------------------------
  {
    chiave: 'TALK_SMTP_MITTENTE',
    gruppo: 'posta-mittente',
    etichetta: frase('Sender'),
    aiuto:
      frase('How it appears to the recipient. The address alone is fine, or «PulseTalk <talk@dominio.it>» to give it a name too.'),
    tipo: 'testo',
    esempio: 'PulseTalk <talk@dominio.it>',
  },

  // -- L'AI: chi porta la chiave --------------------------------------------
  {
    chiave: 'TALK_AI_CHIAVI',
    gruppo: null,
    etichetta: frase('Who brings the key'),
    aiuto:
      frase('«istanza»: the server’s key works for everyone, and you pay. «utente»: everyone connects their own and uses their own credit. «mista»: whoever has one uses theirs, the others fall back on yours.'),
    tipo: 'scelta',
    valori: ['istanza', 'utente', 'mista'],
  },

  // -- L'AI: il collegamento ------------------------------------------------
  {
    chiave: 'TALK_AI_BASE_URL',
    gruppo: 'ai-collegamento',
    etichetta: frase('Service address'),
    aiuto:
      frase('Leave it empty for OpenAI. Point it elsewhere for a compatible service, at home or not: it is the same address for chat, transcription and images.'),
    tipo: 'url',
    esempio: 'https://api.openai.com/v1',
  },
  {
    chiave: 'TALK_AI_API_KEY',
    gruppo: 'ai-collegamento',
    etichetta: frase('API key'),
    aiuto:
      frase('Without it all of the AI is off, transcription included: it is the first thing the server looks at. With a home service that does not ask for authentication, write something anyway, for example «locale».'),
    tipo: 'testo',
    segreta: true,
  },
  {
    chiave: 'TALK_AI_FORMATO',
    gruppo: 'ai-collegamento',
    etichetta: frase('Dialect'),
    aiuto:
      frase('«auto» guesses from the address: Responses on OpenAI’s domain, /chat/completions anywhere else. Force it by hand only in the in-between cases, like a proxy to OpenAI on your own domain.'),
    tipo: 'scelta',
    valori: ['auto', 'responses', 'chat'],
  },

  // -- L'AI: i modelli ------------------------------------------------------
  {
    chiave: 'TALK_AI_STT_MODEL',
    gruppo: 'ai-modelli',
    etichetta: frase('Transcription model'),
    aiuto: frase('It turns on Auto Writer. On OpenAI today it is «gpt-transcribe»; «whisper-1» is still valid.'),
    tipo: 'testo',
    esempio: 'gpt-transcribe',
  },
  {
    chiave: 'TALK_AI_CHAT_MODEL',
    gruppo: 'ai-modelli',
    etichetta: frase('Chat model'),
    aiuto:
      frase('It turns on the AI in the chats and Auto Writer’s "Summarise conversation" button. They are the same capability: without it, transcription works but the summary does not.'),
    tipo: 'testo',
    esempio: 'gpt-5',
  },
  {
    chiave: 'TALK_AI_IMAGE_MODEL',
    gruppo: 'ai-modelli',
    etichetta: frase('Image model'),
    aiuto: frase('Only if you want to generate images from this same service.'),
    tipo: 'testo',
    esempio: 'gpt-image-1',
  },

  // -- L'AI: cosa puo' fare in piu' -----------------------------------------
  {
    chiave: 'TALK_AI_WEB_SEARCH',
    gruppo: 'ai-extra',
    etichetta: frase('Web search'),
    aiuto:
      frase('Lets the model search the web when it answers in the chats. It only exists inside the Responses API: with /chat/completions there is nothing to turn on.'),
    tipo: 'interruttore',
  },

  // -- Le GIF ---------------------------------------------------------------
  {
    chiave: 'TALK_TENOR_API_KEY',
    gruppo: 'gif-provider',
    etichetta: frase('Tenor key'),
    aiuto: frase('The preferred GIF provider. You get it from the Google Cloud console, "Tenor" API.'),
    tipo: 'testo',
    segreta: true,
  },
  {
    chiave: 'TALK_GIPHY_API_KEY',
    gruppo: 'gif-provider',
    etichetta: frase('Giphy key'),
    aiuto: frase('The alternative, used only if Tenor is not there. It still gives keys to whoever asks.'),
    tipo: 'testo',
    segreta: true,
  },

  // -- Le immagini ----------------------------------------------------------
  {
    chiave: 'TALK_UNSPLASH_ACCESS_KEY',
    gruppo: 'immagini-ricerca',
    etichetta: frase('Unsplash key'),
    aiuto: frase('It is for searching images, not generating them.'),
    tipo: 'testo',
    segreta: true,
  },
  {
    chiave: 'TALK_IMMAGINI_URL',
    gruppo: 'immagini-generazione',
    etichetta: frase('Stable Diffusion at home'),
    aiuto:
      frase('The address of a Stable Diffusion WebUI on your network. If it is there, it generates instead of OpenAI: free, and the prompts never leave home.'),
    tipo: 'url',
    esempio: 'http://192.168.1.10:7860',
  },

  // -- La musica: cosa si offre ---------------------------------------------
  {
    chiave: 'TALK_MUSICA_MODO',
    gruppo: 'musica-scelta',
    etichetta: frase('What can be listened to together'),
    aiuto:
      frase('«tutti» offers what you have configured. «spotify» or «biblioteca» offer only one even if both are there: it is for deciding, not configuring. A company that does not want third-party personal accounts on its network sets «biblioteca».'),
    tipo: 'scelta',
    valori: ['tutti', 'spotify', 'biblioteca'],
  },

  // -- La musica: la cartella del NAS ---------------------------------------
  {
    chiave: 'TALK_MUSICA_DIR',
    gruppo: 'musica-biblioteca',
    etichetta: frase('Music folder'),
    aiuto:
      frase('The path **inside the container**, not the one on the NAS. The docker-compose mounts your folder on /musica: if you followed it, write just /musica here. Empty means no library.'),
    tipo: 'testo',
    esempio: '/musica',
  },
  {
    chiave: 'TALK_MUSICA_NOME',
    gruppo: 'musica-biblioteca',
    etichetta: frase('What it is called'),
    aiuto:
      frase('The name people see instead of «Library». Looks only: «Home NAS», «Office Archive».'),
    tipo: 'testo',
    esempio: frase('Home NAS'),
  },

  // -- La musica: Spotify ---------------------------------------------------
  {
    chiave: 'SPOTIFY_CLIENT_ID',
    gruppo: 'musica-app',
    etichetta: frase('Spotify Client ID'),
    aiuto: frase('From Spotify’s developer dashboard. Without it, the shared queue stays a list that does not play.'),
    tipo: 'testo',
  },
  {
    chiave: 'SPOTIFY_CLIENT_SECRET',
    gruppo: 'musica-app',
    etichetta: frase('Spotify Client secret'),
    aiuto: frase('It lives here and not in the app: a secret inside a program installed on twenty computers is no longer a secret.'),
    tipo: 'testo',
    segreta: true,
  },
  // -- Le registrazioni -----------------------------------------------------
  {
    chiave: 'TALK_REGISTRAZIONE',
    gruppo: 'registrazione-regola',
    etichetta: frase('Who can record, and on what terms'),
    aiuto:
      frase('«Free»: anyone records, and whoever does not consent stays out of the audio. «Everyone’s consent»: it does not start until everyone in the room has answered, and stops if someone who has not said yes comes in. «Forbidden»: the button is not there. It applies to the real app; a modified program or OBS open alongside record anyway, and no setting can change that.'),
    tipo: 'scelta',
    valori: ['libera', 'consenso-di-tutti', 'vietata'],
  },

  // -- Il lavoro ------------------------------------------------------------
  {
    chiave: 'TALK_LAVORO',
    gruppo: 'lavoro-ore',
    etichetta: frase('Log the hours spent in voice channels'),
    aiuto:
      frase('On, the server notes every minute who is in a voice channel and adds it to the day’s total. Everyone sees their own in «My hours», which without this switch does not even appear; you see everyone’s totals. The detail - which channel, and whether the microphone was off or picking up nothing - only the person concerned sees: on disk it sits in an encrypted file next to the totals, and it is read back with `pulse-talk ore-dettaglio`. Off, nothing is written and the rows already written stay where they are.'),
    tipo: 'interruttore',
  },
  {
    chiave: 'TALK_LAVORO_ORE',
    gruppo: 'lavoro-ore',
    etichetta: frase('Hours expected in a week'),
    aiuto:
      frase('It only serves to say «three to go»: it blocks nothing and warns nobody. Monday to Saturday; Sunday does not count and the week starts again.'),
    tipo: 'testo',
    esempio: '40',
  },

  // -- La chiamata: quanta gente, e quanta banda -----------------------------
  {
    chiave: 'TALK_MAX_PERSONE',
    gruppo: 'chiamata-tetti',
    etichetta: frase('People in a room'),
    aiuto:
      frase('0 means no limit, and it is the default: the room fills up as long as the line holds. A number tells the SFU, which from then on refuses whoever arrives on top — and refuses them before they get in, not by throwing someone out. It applies from the next time a room is born: the ones alive now keep the number they were born with, and die five minutes after the last one leaves.'),
    tipo: 'numero',
    min: 0,
    max: 200,
    passo: 1,
    unita: 'persone',
    esempio: '0',
  },
  {
    chiave: 'TALK_MAX_BITRATE_SCHERMO',
    gruppo: 'chiamata-tetti',
    etichetta: frase('Maximum bitrate of a share'),
    aiuto:
      frase('The ceiling for each shared screen, not the room’s total: three people sharing together ask three times as much of your upload line. The slider goes up to 128, which is the technical ceiling and not a value to use — the app asks for 50 at most, which is the «No compromises» preset, so from 50 up this field means «no limit». Lowering it shrinks every preset without removing any: whoever picks 4K60 still gets it, within the bandwidth you leave them. For reference: free Discord stops at 2.5, Nitro at 8.'),
    tipo: 'numero',
    min: 1,
    max: 128,
    passo: 0.5,
    unita: 'Mbit/s',
    fattore: 1_000_000,
    esempio: '50',
  },
  {
    chiave: 'TALK_MAX_STREAM_PER_PERSONA',
    gruppo: 'chiamata-tetti',
    etichetta: frase('Simultaneous shares, per person'),
    aiuto:
      frase('How many screens **a single person** can keep open at the same time: two monitors plus the camera make three, and four — the default — leaves room for a capture card. It is not a ceiling on the room: ten people with four each are still forty streams. Whoever tries beyond the ceiling gets a no from the app, saying how many this server allows; shares already open do not close by themselves when it is lowered.'),
    tipo: 'numero',
    min: 1,
    max: 16,
    passo: 1,
    unita: 'condivisioni',
    esempio: '4',
  },

  // -- La chiamata: la pulsantiera dei suoni ---------------------------------
  {
    chiave: 'TALK_SUONI_CHI_CARICA',
    gruppo: 'chiamata-suoni',
    etichetta: frase('Who can add sounds'),
    aiuto:
      frase('«tutti»: anyone inside the space uploads, and the brake is the two ceilings below — how many in all and how many each. «admin»: you put the soundboard together, and it applies to every space on the instance; the others just press it, and the two per-person ceilings no longer count for anyone. Changing it deletes nothing: sounds already uploaded stay where they are.'),
    tipo: 'scelta',
    valori: ['tutti', 'admin'],
    esempio: 'tutti',
  },
  {
    chiave: 'TALK_MAX_SUONI_SPAZIO',
    gruppo: 'chiamata-suoni',
    etichetta: frase('Sounds per server'),
    aiuto:
      frase('How many sounds a space can have in all — what Discord calls a server. It applies to each space separately, not to the whole instance: two spaces with this at 48 can have 48 each. Lowering it deletes nothing: what is already in stays, and the ceiling applies from the next addition.'),
    tipo: 'numero',
    min: 1,
    max: 500,
    passo: 1,
    unita: 'suoni',
    esempio: '48',
  },
  {
    chiave: 'TALK_MAX_SUONI_PERSONA',
    gruppo: 'chiamata-suoni',
    etichetta: frase('Sounds each, per server'),
    aiuto:
      frase('The second brake, and without it the first is not enough: anyone can upload, so a single person would fill the soundboard alone and the space would be full for everyone else. This ceiling is what keeps the list the group’s instead of whoever got there first.'),
    tipo: 'numero',
    min: 1,
    max: 500,
    passo: 1,
    unita: 'suoni',
    esempio: '12',
  },
  {
    chiave: 'TALK_MAX_SUONO',
    gruppo: 'chiamata-suoni',
    etichetta: frase('How big a sound can be'),
    aiuto:
      frase('A megabyte comfortably holds six seconds of good-quality mp3. The server checks the ceiling when the sound is added, and the app says so before uploading: whoever picks a file that is too big knows straight away, with how much would fit.'),
    tipo: 'numero',
    min: 0.05,
    max: 20,
    passo: 0.05,
    unita: 'MB',
    fattore: 1024 * 1024,
    esempio: '1',
  },
  {
    chiave: 'TALK_SECONDI_SUONO',
    gruppo: 'chiamata-suoni',
    etichetta: frase('How long a sound can last'),
    aiuto:
      frase('Beyond a few seconds it is no longer an effect but a track, and for that there is the music session — which pauses, skips and does not start on top of whoever is talking. The app measures the duration by decoding the file before sending it, so a file that is too long is stopped before it takes up the line.'),
    tipo: 'numero',
    min: 1,
    max: 60,
    passo: 1,
    unita: 'secondi',
    esempio: '6',
  },

  // -- La chiamata: cosa si sacrifica quando la banda finisce ----------------
  {
    chiave: 'TALK_DEGRADAZIONE_SCHERMO',
    gruppo: 'chiamata-degradazione',
    etichetta: frase('What to drop first'),
    aiuto:
      frase('«fotogrammi»: motion is kept and resolution drops — the picture softens but does not stutter. «nitidezza»: resolution is kept and frames drop — the text stays readable, motion becomes a slide now and then. Either way «Code and text» stays sharp: it is the only preset that exists to be read, and there a stuttering video costs less than an unreadable line.'),
    tipo: 'scelta',
    valori: ['fotogrammi', 'nitidezza'],
  },

  {
    chiave: 'SPOTIFY_REDIRECT_URI',
    gruppo: 'musica-app',
    etichetta: frase('Redirect address'),
    aiuto:
      frase('It must match character for character the one written in Spotify’s dashboard: they are the ones comparing it.'),
    tipo: 'url',
    esempio: 'https://talk.esempio.it/api/musica/spotify/ritorno',
  },
];

/**
 * Le funzioni, una pagina per ciascuna.
 *
 * `personale` c'e' solo dove una chiave di ciascuno vuol dire davvero
 * qualcosa: un servizio che si paga a consumo, dove far portare a ognuno la
 * propria e' l'unico modo perche' il conto non arrivi tutto a chi amministra.
 *
 * Dove non c'e', c'e' `senzaPersonale` con scritto perche'. Non e' zelo: un
 * interruttore assente e basta e' una domanda che torna ogni sei mesi, e la
 * risposta — "le GIF sono gratis, una chiave sola basta per tutti" — e' una
 * riga che vale la pena scrivere una volta invece di rispondere cinque.
 */
export const CATEGORIE_ISTANZA = [
  {
    id: 'ai',
    nome: frase('Artificial intelligence'),
    sotto:
      frase('A single service for three things: call transcription, the AI in the chats, and images. The address and the key apply to all three; the models turn on one feature each.'),
    personale: {
      /** Il campo che decide, fra quelli scrivibili qui sopra. */
      chiave: 'TALK_AI_CHIAVI',
      titolo: frase('Let everyone bring their own key'),
      sotto:
        frase('AI is paid per use, and it is the only thing in here where whoever uses it can pay for it themselves. Whoever connects theirs writes it in their own settings: it stays there, and yours is not touched.'),
      /** Il valore quando l'interruttore e' spento. */
      spento: 'istanza',
      /** I due modi dell'interruttore acceso, e cosa cambia fra loro. */
      acceso: [
        {
          valore: 'mista',
          nome: frase('Whoever does not have one uses the server’s'),
          sotto:
            frase('Nobody is left without AI: your key acts as a safety net, and whoever connects their own stops using it.'),
        },
        {
          valore: 'utente',
          nome: frase('Whoever does not have one goes without'),
          sotto:
            frase('Nobody else uses your key. For whoever does not connect one the AI is off — and their panel tells them so, instead of pretending nothing is wrong.'),
        },
      ],
      /** Dove va, chi vuole collegare la sua. */
      dove: frase('My AI'),
    },
  },
  {
    id: 'gif',
    nome: frase('GIF'),
    sotto: frase('GIF search in the message composer.'),
    senzaPersonale:
      frase('Here a single key is enough for everyone: searches are free and the limit belongs to the server, not the person. A personal version would be one more question for every new member, with nothing in return.'),
  },
  {
    id: 'immagini',
    nome: frase('Images'),
    sotto: frase('Search them on Unsplash, or generate them from a Stable Diffusion on your network.'),
    senzaPersonale:
      frase('Unsplash is free and works for everyone. Stable Diffusion is called by the server, so the address must be one the server can see: a personal version would point at a machine unreachable from here. Images generated by the AI service follow the «Artificial intelligence» switch instead.'),
  },
  {
    id: 'musica',
    nome: frase('Music'),
    sotto:
      frase('Listening together, from two different places: everyone’s Spotify account, or a folder on your NAS. They do not exclude each other — you can keep both and let people choose, or offer just one.'),
    senzaPersonale:
      frase('Client ID and secret are the app registered on Spotify, and one per server is needed — not one per person. The personal account already connects by itself: everyone signs in with their own when they start listening. The library, instead, belongs to the server and has nothing to connect: whoever joins the call hears it.'),
  },
  {
    id: 'registrazione',
    nome: frase('Recordings'),
    sotto:
      frase('Recording a call means taking other people’s voices home. Here you decide on what terms it can be done on this server, and read who did it.'),
    senzaPersonale:
      frase('There is no personal version, and it would be a contradiction: it is a rule that protects whoever is recorded, not whoever records. If everyone could loosen it for themselves, it would no longer protect anyone.'),
  },
  {
    id: 'lavoro',
    nome: frase('Work'),
    sotto:
      frase('Things only useful to those who use PulseTalk for work, and that on a server of friends stay off. They stay off until you turn them on.'),
    senzaPersonale:
      frase('There is no personal version, and there could not be: an hours log that everyone turns on and off for themselves is not a log. Whoever works in here, though, sees all their own numbers, from their settings, with the same precision you see.'),
  },
  {
    id: 'chiamata',
    nome: frase('Calls'),
    sotto:
      frase('How many people fit in a room and how much bandwidth a share takes. They are the numbers the app asks the server for on entry and adapts to by itself: changing them here does not require anyone to reinstall anything.'),
    senzaPersonale:
      frase('There is no personal version, and it would have nothing to measure: these are not the tastes of whoever streams but the upload line of your home, which is only one and has to be shared among everyone streaming at the same moment. Whoever streams still picks the preset they want; these ceilings say within what.'),
  },
  {
    id: 'posta',
    nome: frase('Mail'),
    sotto:
      frase('It is used to confirm the address of whoever adds it to their account, and to recover a forgotten password. Without it, those two things stay off and whoever forgets their password asks an admin.'),
    senzaPersonale:
      frase('Here a single mailbox is the point: the messages leave from the server and must come from an address the recipient recognises as yours. A mailbox per person would mean the code to get back in comes from someone else’s address, which is exactly the shape of a scam.'),
  },
];

/**
 * I gruppi: quali campi si compilano insieme, dentro a una categoria.
 *
 * L'ordine e' quello in cui si riempiono davvero — prima dove sta il servizio
 * e con che chiave ci si presenta, poi cosa gli si chiede di fare.
 */
export const GRUPPI_ISTANZA = [
  {
    id: 'ai-collegamento',
    categoria: 'ai',
    nome: frase('Connection'),
    sotto: frase('Where the service is, and which key you introduce yourself with. Without these the rest does not start.'),
  },
  {
    id: 'ai-modelli',
    categoria: 'ai',
    nome: frase('Models'),
    sotto:
      frase('One per feature: the one you leave empty is the feature that stays off, even with the right key.'),
  },
  {
    id: 'ai-extra',
    categoria: 'ai',
    nome: frase('What else it can do'),
    sotto: frase('Capabilities the model uses while answering, on top of what it already knows.'),
  },
  {
    id: 'gif-provider',
    categoria: 'gif',
    nome: frase('Provider'),
    sotto: frase('Tenor first. Giphy comes into play only if Tenor is not there.'),
  },
  {
    id: 'immagini-ricerca',
    categoria: 'immagini',
    nome: frase('Search'),
    sotto: frase('Images that already exist, searched by word.'),
  },
  {
    id: 'immagini-generazione',
    categoria: 'immagini',
    nome: frase('Generation at home'),
    sotto: frase('Images that do not exist yet, made by a machine on your network instead of by OpenAI.'),
  },
  {
    id: 'registrazione-regola',
    categoria: 'registrazione',
    nome: frase('The rule'),
    sotto:
      frase('What has to happen before a call can be recorded. The server keeps the log of who recorded what anyway, and it cannot be turned off.'),
  },
  {
    id: 'lavoro-ore',
    categoria: 'lavoro',
    nome: frase('Hours in voice channels'),
    sotto:
      frase('How much time everyone spends in calls, added up per day, plus the personal detail of where those hours went. It is the only work setting there is now; the others, when needed, will sit here next to it.'),
  },
  {
    id: 'chiamata-tetti',
    categoria: 'chiamata',
    nome: frase('The ceilings'),
    sotto:
      frase('The most the server is willing to bear. It is not the quality in use — whoever streams picks that — but the wall their choice stops against.'),
  },
  {
    id: 'chiamata-suoni',
    categoria: 'chiamata',
    nome: frase('The soundboard'),
    sotto:
      frase('The sounds pressed during a call that everyone hears. The first row decides who adds them: anyone inside the space — the rule the soundboard was born with — or you only. If anyone adds them, the brake is not the permissions but the four numbers below: how many in all, how many each, how big and how long.'),
  },
  {
    id: 'chiamata-degradazione',
    categoria: 'chiamata',
    nome: frase('When bandwidth is not enough'),
    sotto:
      frase('Sooner or later it is not enough: someone opens a torrent, someone else joins the call, and the same share has to fit in half the space. Here you decide what to lose first — because something gets lost anyway, and choosing it is better than letting the encoder decide.'),
  },
  {
    id: 'musica-scelta',
    categoria: 'musica',
    nome: frase('What is offered'),
    sotto:
      frase('The first question, before the credentials: which of the two routes can be opened in a call. It only makes sense to touch it if you have configured both.'),
  },
  {
    id: 'musica-biblioteca',
    categoria: 'musica',
    nome: frase('Your library'),
    sotto:
      frase('A folder of music files on the NAS, mounted inside the container. The server reads it: title, artist, album and duration come from the tags written inside the files, not from the name. Nobody touches the files — they are only read.'),
  },
  {
    id: 'musica-app',
    categoria: 'musica',
    nome: frase('Spotify app'),
    sotto:
      frase('The three values from the developer dashboard. They go together: a single wrong one and the authorisation does not come back.'),
  },
  {
    id: 'posta-server',
    categoria: 'posta',
    nome: frase('Mail server'),
    sotto:
      frase('Your domain’s, or a sending service’s. A NAS that sends mail on its own almost always ends up in spam: better to lean on whoever already handles your mail.'),
  },
  {
    id: 'posta-mittente',
    categoria: 'posta',
    nome: frase('Who they come from'),
    sotto:
      frase('The name and address that show up in the recipient’s inbox. It must be a mailbox that server is authorised to use, or the message gets rejected without anyone noticing.'),
  },
];

const PER_CHIAVE = new Map(CAMPI_ISTANZA.map((c) => [c.chiave, c]));

/** Il campo con questo nome, o null se non e' fra quelli scrivibili. */
export function campoIstanza(chiave) {
  return PER_CHIAVE.get(String(chiave)) ?? null;
}

/**
 * Le ultime quattro cifre, per riconoscere una chiave senza consegnarla.
 *
 * Sotto gli otto caratteri non si mostra niente: su un valore corto quattro
 * cifre sono meta' del segreto, e "riconoscerla" non vale quel prezzo.
 */
export function coda(valore) {
  const testo = String(valore ?? '');
  return testo.length >= 8 ? testo.slice(-4) : null;
}

/**
 * Cosa vale davvero, e da dove viene.
 *
 * Il database vince sull'ambiente, ed e' l'unico ordine che rende utile questo
 * pannello: al contrario, una variabile scritta una volta nel docker-compose
 * bloccherebbe per sempre il campo corrispondente, e il modulo direbbe bugie.
 * Svuotare un campo cancella la riga e fa riemergere il valore del container,
 * che e' il modo di dire "ci ripenso" senza dover ricordare cosa c'era prima.
 */
export function ambienteEffettivo(env, righe) {
  const fuori = { ...env };
  for (const [chiave, valore] of Object.entries(righe)) {
    if (!PER_CHIAVE.has(chiave)) continue;
    fuori[chiave] = valore;
  }
  return fuori;
}

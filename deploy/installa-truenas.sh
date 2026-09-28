#!/bin/sh
#
# installa-truenas.sh - le due cose che su TrueNAS vanno messe nel middleware.
#
# Si lancia una volta sola, sul NAS, come root:
#
#     /mnt/Ratchet/pulsetalk/deploy/installa-truenas.sh
#
# Rilanciarlo non fa danni: quello che c'e' gia' lo lascia stare.
#
# Perche' passare da `midclt` e non scrivere i file a mano: su TrueNAS SCALE
# /etc viene riscritto dal middleware a ogni avvio e a ogni aggiornamento. Una
# riga in `crontab -e` e una in `/etc/sysctl.conf` funzionano fino al primo
# aggiornamento e poi spariscono senza dire niente — cioe' proprio quando
# nessuno se lo aspetta piu'. `midclt` e' la stessa interfaccia delle pagine
# Sistema -> Cron Jobs e Sistema -> Sysctl: quello che scrive li' resta.
#
# Le due cose sono:
#
#   1. il cron della guardia, che riavvia la SFU quando la linea cambia IP
#      pubblico. Vedi `guardia-ip.sh` per il guasto che evita.
#
#   2. il buffer di ricezione UDP del kernel. Quello di serie (212992 byte) e'
#      tarato su una macchina che riceve poco; una SFU riceve i pacchetti di
#      tutti quelli che parlano insieme, e quando il buffer si riempie il
#      kernel li butta via prima ancora che LiveKit li veda. Si sente come
#      voce che si sgrana quando la stanza si riempie, ed e' il tipo di guasto
#      che non compare mai nelle prove a due persone. LiveKit lo dice da solo
#      a ogni avvio:
#
#        WARN UDP receive buffer is too small for a production set-up
#             {"current": 425984, "suggested": 5000000}

set -eu

QUI=$(cd "$(dirname "$0")" && pwd)
GUARDIA="$QUI/guardia-ip.sh"
CONTAINER="${SFU_CONTAINER:-pulse-talk-sfu}"

if ! command -v midclt >/dev/null 2>&1; then
  echo "Niente midclt: questo non e' un TrueNAS." >&2
  echo "Altrove: $GUARDIA in un cron ogni cinque minuti come root, e" >&2
  echo "net.core.rmem_max=5000000 in /etc/sysctl.d/." >&2
  exit 1
fi

# -- 1. La guardia ----------------------------------------------------------

if [ ! -x "$GUARDIA" ]; then
  echo "Manca $GUARDIA, o non e' eseguibile (chmod +x)." >&2
  exit 1
fi

if midclt call cronjob.query '[]' | grep -q "$GUARDIA"; then
  echo "Il cron della guardia c'e' gia'."
else
  # `stdout: false` e `stderr: false` non spengono la guardia: spengono la
  # posta. Un cron che parla ogni cinque minuti manda 288 mail al giorno, e
  # dopo due giorni non le legge piu' nessuno — comprese quelle che dicono
  # qualcosa. Cio' che c'e' da sapere la guardia lo scrive nel suo diario, e lo
  # scrive solo quando succede davvero qualcosa.
  midclt call cronjob.create "{
    \"user\": \"root\",
    \"command\": \"$GUARDIA\",
    \"description\": \"PulseTalk: riavvia la SFU quando cambia IP pubblico\",
    \"schedule\": {\"minute\": \"*/5\", \"hour\": \"*\", \"dom\": \"*\", \"month\": \"*\", \"dow\": \"*\"},
    \"enabled\": true,
    \"stdout\": false,
    \"stderr\": false
  }" >/dev/null
  echo "Guardia installata: gira ogni cinque minuti."
  echo "Diario: /var/log/pulsetalk-guardia-ip.log — vuoto finche' l'IP non cambia."
fi

# -- 2. Il buffer UDP -------------------------------------------------------

if midclt call tunable.query '[]' | grep -q 'net.core.rmem_max'; then
  echo "Il tunable net.core.rmem_max c'e' gia'."
else
  midclt call tunable.create "{
    \"type\": \"SYSCTL\",
    \"var\": \"net.core.rmem_max\",
    \"value\": \"5000000\",
    \"comment\": \"PulseTalk: buffer di ricezione UDP per la SFU\",
    \"enabled\": true
  }" >/dev/null
  echo "Buffer UDP alzato: net.core.rmem_max = $(sysctl -n net.core.rmem_max)"
fi

# -- 3. Il riavvio, se si puo' ----------------------------------------------
#
# Il buffer se lo prende chi apre la socket, e la socket la SFU l'ha aperta
# all'avvio: finche' non riparte, il valore nuovo non lo usa nessuno.
#
# Chi c'e' dentro lo si chiede al log della SFU stessa: il piano di controllo
# le domanda l'elenco delle stanze ogni minuto, e la risposta e' li' scritta.
# `"room": []` vuol dire che non c'e' nessuno, e allora si riavvia subito.
# Altrimenti no: qui, a differenza di un IP cambiato, le chiamate in corso
# funzionano, e interromperle per un buffer non vale.

ultima=$(docker logs --tail 300 "$CONTAINER" 2>&1 | grep 'RoomService.ListRooms' | tail -1 || true)

case "$ultima" in
  *'"room": []'* | '')
    docker restart "$CONTAINER" >/dev/null
    echo "SFU riavviata: adesso usa il buffer nuovo."
    ;;
  *)
    echo "C'e' qualcuno in chiamata: non riavvio."
    echo "Quando la stanza si svuota: docker restart $CONTAINER"
    ;;
esac

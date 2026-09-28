#!/bin/sh
#
# guardia-ip.sh - riavvia la SFU quando la linea cambia IP pubblico.
#
# Il guasto che questo script esiste per evitare.
#
# LiveKit, con `use_external_ip: true`, scopre l'indirizzo pubblico della linea
# una volta sola: all'avvio. Da quel momento lo mette in ogni candidato ICE che
# annuncia, e non lo guarda mai piu'. Su una linea di casa con IP dinamico, il
# giorno in cui l'operatore cambia indirizzo succede questo:
#
#   - il DDNS aggiorna i due record DNS, e la segnalazione continua a
#     funzionare: le app trovano `sfu.<dominio>` e si collegano;
#   - la SFU continua ad annunciare il vecchio indirizzo, che adesso e' di
#     qualcun altro;
#   - chi e' fuori casa entra in chiamata, vede tutti gli altri, e non sente
#     niente. Per sempre, finche' qualcuno non riavvia il container.
#
# Non c'e' nessun errore da nessuna parte. La chiamata "funziona": e' solo muta.
# E' lo stesso modo di rompersi del port forward mancante, e si riconosce con
# la stessa difficolta'.
#
# Cosa fa questo script: confronta l'IP pubblico di adesso con quello che la
# SFU ha annunciato all'ultimo avvio — glielo si chiede al suo stesso log, che
# e' l'unico posto in cui quel valore e' scritto — e se sono diversi la
# riavvia. Niente stato su disco da tenere allineato: la verita' e' nel log del
# processo che deve cambiare idea.
#
# Perche' riavviare senza guardare se c'e' gente dentro: se l'IP e' cambiato,
# le chiamate in corso sono gia' mute. Non c'e' niente da preservare, e
# aspettare vuol dire solo restare rotti piu' a lungo.
#
# Installazione, su TrueNAS SCALE (Sistema -> Cron Jobs, oppure da riga di
# comando con `midclt`), ogni cinque minuti, come root:
#
#     /mnt/Ratchet/pulsetalk/deploy/guardia-ip.sh
#
# Cinque minuti e' la finestra di silenzio che si accetta: un IP cambia una
# volta ogni settimane, e questo script a vuoto costa una richiesta HTTP.

set -eu

CONTAINER="${SFU_CONTAINER:-pulse-talk-sfu}"
DIARIO="${GUARDIA_LOG:-/var/log/pulsetalk-guardia-ip.log}"

nota() {
  echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >>"$DIARIO" 2>/dev/null || true
}

# L'IP pubblico di adesso. Due servizi e non uno: se il primo e' giu' non si
# deve concludere che la linea e' cambiata — la conclusione sbagliata qui
# costerebbe un riavvio inutile in mezzo a una riunione.
pubblico=$(curl -s -4 --max-time 10 https://api.ipify.org 2>/dev/null || true)
if [ -z "$pubblico" ]; then
  pubblico=$(curl -s -4 --max-time 10 https://ifconfig.me 2>/dev/null || true)
fi

# Niente risposta: la linea e' giu' o i due servizi sono irraggiungibili. In
# entrambi i casi non si sa niente, e non sapere niente non e' un motivo per
# riavviare.
case "$pubblico" in
  *[!0-9.]* | '') exit 0 ;;
esac

# Quello che la SFU ha annunciato all'ultimo avvio. La riga e' questa:
#
#   INFO livekit service/server.go:292 starting LiveKit server {"nodeIP": "1.2.3.4", ...}
#
# `tail -1` perche' nel log ci sono tutti gli avvii, e conta l'ultimo.
annunciato=$(docker logs "$CONTAINER" 2>&1 |
  grep 'starting LiveKit server' |
  tail -1 |
  sed -n 's/.*"nodeIP": *"\([^"]*\)".*/\1/p')

# Il container non c'e', non e' mai partito, o il log e' stato ruotato via.
# Senza il termine di paragone non si decide niente.
if [ -z "$annunciato" ]; then
  nota "non trovo l'IP annunciato dalla SFU: non faccio niente"
  exit 0
fi

if [ "$pubblico" = "$annunciato" ]; then
  exit 0
fi

nota "la linea e' passata da $annunciato a $pubblico: riavvio $CONTAINER"
docker restart "$CONTAINER" >/dev/null
nota "riavviata"

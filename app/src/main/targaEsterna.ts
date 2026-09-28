import { app } from 'electron'
import { spawn } from 'node:child_process'
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BORDO, CHIARO, FONDO, PROFILO, TESTO, VIVO, VOCE } from './marchio'

/**
 * La targa che sopravvive all'aggiornamento.
 *
 * ## Il buco che chiude
 *
 * `schermataAggiornamento.ts` copre due momenti: l'uscita e il ritorno. In
 * mezzo c'e' il pezzo piu' lungo — l'installer NSIS che sostituisce i file — e
 * quello **da dentro l'applicazione non si puo' coprire**, perche' per
 * disegnare una finestra serve un processo vivo e in quel momento il nostro e'
 * morto. Sono i secondi in cui non c'e' niente sullo schermo, cioe' proprio
 * quelli in cui uno si chiede se ha rotto qualcosa.
 *
 * Questo modulo mette li' un secondo programma che non muore con noi.
 *
 * ## Perche' PowerShell e non un eseguibile nostro
 *
 * Il guardiano deve avere tre proprieta' insieme: esistere su ogni macchina
 * Windows senza installare niente, saper disegnare una finestra decente, e
 * **stare fuori dalla cartella di installazione** — l'installer di
 * electron-builder chiude i processi che girano da li' dentro, quindi un
 * secondo `.exe` accanto al primo verrebbe ucciso proprio nel momento in cui
 * deve lavorare.
 *
 * Un eseguibile nostro le avrebbe tutt'e tre, al prezzo di un compilatore in
 * piu' nella catena di build e di una seconda firma. `powershell.exe` c'e'
 * sempre, sa aprire una finestra WPF, e lo script vive in `%TEMP%`: NSIS non
 * sa nemmeno che esiste.
 *
 * Il prezzo e' che puo' non partire: una macchina con criteri di esecuzione
 * chiusi, o un antivirus che non ama PowerShell avviato di nascosto, lo
 * fermano. Per questo **non si scommette**: si aspetta che il guardiano dica di
 * essere a schermo, e se non lo dice entro due secondi e mezzo si torna alla
 * targa di prima, quella dentro all'applicazione. Si perde la copertura del
 * pezzo in mezzo, non l'aggiornamento.
 *
 * ## I due file che fanno da conversazione
 *
 * Fra due processi che non si conoscono passa solo il disco.
 *
 *   `targa-pronta`   lo scrive il guardiano quando la finestra e' dipinta.
 *                    E' la risposta a «sei partito davvero?», e senza quella
 *                    risposta non ci fidiamo.
 *   `targa-esterna`  lo scriviamo noi prima di uscire e lo cancella
 *                    l'applicazione tornata su, quando ha finito di caricare.
 *                    Finche' c'e', il guardiano resta a schermo.
 *
 * Il guardiano ha anche una scadenza sua, tre minuti: se l'aggiornamento va
 * storto e nessuno torna a cancellargli il file, se ne va da solo invece di
 * restare appeso sopra a tutto per sempre.
 */

/** Dove si scrivono i due segnali, e dove finisce lo script. */
function percorsi(): { pronta: string; guardia: string; script: string } {
  const dati = app.getPath('userData')
  return {
    pronta: join(dati, 'targa-pronta'),
    guardia: join(dati, 'targa-esterna'),
    script: join(app.getPath('temp'), 'pulsetalk-targa.ps1')
  }
}

/**
 * Lo script del guardiano, come testo.
 *
 * Puro apposta - dentro non c'e' `electron` e non si tocca il disco - cosi' si
 * puo' generare e far girare da fuori per vedere se lo XAML si compila davvero.
 * Uno XAML sbagliato non si annuncia: il guardiano non parte, si ricade sulla
 * targa di dentro, e l'unico segno e' che la copertura torna quella di prima.
 *
 * Tutto in ASCII di proposito: PowerShell 5.1 legge un file senza BOM con la
 * tabella ANSI della macchina, e una lettera accentata scritta qui diventerebbe
 * un carattere a caso su un computer configurato in un'altra lingua. Le frasi
 * usano gli apostrofi dritti come il resto dei commenti di questo progetto.
 *
 * Il disegno e' lo stesso della targa interna, rifatto in XAML: stessi vertici
 * del profilo, stesse tre lineette con le stesse tre durate, stessi colori. Non
 * si vedono mai insieme — o parte questo, o parte quella — quindi non c'e' un
 * passaggio dall'uno all'altro da nascondere; devono pero' essere la stessa
 * cosa per chi le vede in due aggiornamenti diversi.
 */
export function scriptTarga(
  versione: string,
  titolo: string,
  sotto: string,
  pronta: string,
  guardia: string
): string {
  const punti = PROFILO.map(([x, y]) => `${(x * 100).toFixed(1)},${(y * 100).toFixed(1)}`).join(' ')

  // Le stesse tre durate della targa interna, e per la stessa ragione: non
  // sono multiple l'una dell'altra, quindi il gruppo non torna mai allo stesso
  // allineamento e non si vede dove il ciclo ricomincia.
  const onde = VOCE.map(
    (v, i) => `
      <DoubleAnimation Storyboard.TargetName="V${i}" Storyboard.TargetProperty="X"
        From="0" To="26" Duration="0:0:${v.durata}" RepeatBehavior="Forever"/>
      <DoubleAnimationUsingKeyFrames Storyboard.TargetName="L${i}"
        Storyboard.TargetProperty="Opacity" Duration="0:0:${v.durata}" RepeatBehavior="Forever">
        <LinearDoubleKeyFrame Value="0" KeyTime="0%"/>
        <LinearDoubleKeyFrame Value="1" KeyTime="12%"/>
        <LinearDoubleKeyFrame Value="1" KeyTime="62%"/>
        <LinearDoubleKeyFrame Value="0" KeyTime="100%"/>
      </DoubleAnimationUsingKeyFrames>`
  ).join('')

  // Ogni lineetta porta due nomi: uno sulla riga, per l'opacita', e uno sulla
  // trasformazione, per la corsa in avanti. In WPF il bersaglio di
  // un'animazione deve avere un nome, e sono due proprieta' di due oggetti
  // diversi.
  const lineette = VOCE.map((v, i) => {
    const y = (v.y * 100).toFixed(1)
    const da = (v.da * 100).toFixed(1)
    const a = (v.a * 100).toFixed(1)
    return `<Line x:Name="L${i}" X1="${da}" Y1="${y}" X2="${a}" Y2="${y}" Stroke="${VIVO}" StrokeThickness="5.2" StrokeStartLineCap="Round" StrokeEndLineCap="Round" Opacity="0"><Line.RenderTransform><TranslateTransform x:Name="V${i}"/></Line.RenderTransform></Line>`
  }).join('')

  // Il nome spaziato a mano: WPF non ha la crenatura allargata, e i quattro
  // spazi sottili fra le lettere sono l'unico modo di ottenere la stessa aria
  // che in CSS da' `letter-spacing`.
  const nome = 'PULSETALK'.split('').join(' ')

  const xaml = `<Window
  xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
  xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
  WindowStyle="None" AllowsTransparency="True" Background="Transparent"
  ResizeMode="NoResize" ShowInTaskbar="False" Topmost="True"
  WindowStartupLocation="CenterScreen" Width="520" Height="268"
  FontFamily="Segoe UI">
  <Border CornerRadius="16" BorderThickness="1" BorderBrush="${BORDO}">
    <Border.Background>
      <RadialGradientBrush GradientOrigin="0.08,0" Center="0.08,0" RadiusX="1.2" RadiusY="1.4">
        <GradientStop Color="#16203a" Offset="0"/>
        <GradientStop Color="${FONDO}" Offset="0.62"/>
      </RadialGradientBrush>
    </Border.Background>
    <Grid Margin="32,30,32,24">
      <Grid.RowDefinitions>
        <RowDefinition Height="*"/>
        <RowDefinition Height="Auto"/>
      </Grid.RowDefinitions>
      <StackPanel Orientation="Horizontal" VerticalAlignment="Center">
        <Viewbox Width="104" Height="104">
          <Canvas Width="100" Height="100">
            <Polyline Points="${punti}" Stroke="${VIVO}" StrokeThickness="5.2"
              StrokeLineJoin="Round" StrokeStartLineCap="Round" StrokeEndLineCap="Round"/>
            ${lineette}
          </Canvas>
        </Viewbox>
        <StackPanel Margin="26,0,0,0" VerticalAlignment="Center">
          <TextBlock Text="${nome}" FontSize="30" FontWeight="SemiBold" Foreground="${CHIARO}"/>
          <TextBlock Text="${versione}" FontSize="12" Foreground="${VIVO}" Margin="0,9,0,0"/>
        </StackPanel>
      </StackPanel>
      <StackPanel Grid.Row="1">
        <TextBlock Text="${xml(titolo)}" FontSize="13" FontWeight="SemiBold" Foreground="${CHIARO}"/>
        <TextBlock Text="${xml(sotto)}" FontSize="12.5" Foreground="${TESTO}" Margin="0,2,0,0"/>
        <Border Height="3" CornerRadius="2" Background="#1a2030" Margin="0,10,0,0" ClipToBounds="True">
          <Rectangle Width="120" Fill="${VIVO}" RadiusX="2" RadiusY="2" HorizontalAlignment="Left">
            <Rectangle.RenderTransform><TranslateTransform x:Name="Corsa"/></Rectangle.RenderTransform>
          </Rectangle>
        </Border>
      </StackPanel>
    </Grid>
  </Border>
  <Window.Triggers>
    <EventTrigger RoutedEvent="Window.Loaded">
      <BeginStoryboard>
        <Storyboard>
          <DoubleAnimation Storyboard.TargetName="Corsa" Storyboard.TargetProperty="X"
            From="-120" To="456" Duration="0:0:1.5" RepeatBehavior="Forever"/>${onde}
        </Storyboard>
      </BeginStoryboard>
    </EventTrigger>
  </Window.Triggers>
</Window>`

  // `@'...'@` letterale e non `@"..."@`: dentro allo XAML ci sono `$` e apici
  // che PowerShell interpreterebbe. Il terminatore deve stare in colonna zero.
  const ps = `$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName PresentationFramework
  Add-Type -AssemblyName PresentationCore
  Add-Type -AssemblyName WindowsBase
} catch { exit }

$xaml = @'
${xaml}
'@

$pronta = ${citazione(pronta)}
$guardia = ${citazione(guardia)}

try {
  $lettore = New-Object System.Xml.XmlNodeReader ([xml]$xaml)
  $finestra = [Windows.Markup.XamlReader]::Load($lettore)
} catch { exit }

# Si prende da qualunque punto e si porta dove si vuole: la finestra non ha
# cornice, quindi non c'e' una barra del titolo da cui tirarla, e sta sopra a
# tutto proprio dove uno potrebbe avere qualcosa da guardare mentre aspetta.
$finestra.Add_MouseLeftButtonDown({ try { $finestra.DragMove() } catch {} })

# Il segnale di «ci sono»: lo scrive quando ha davvero dipinto, non quando e'
# stata creata. Chi ci aspetta deve sapere che c'e' qualcosa a schermo, non che
# un oggetto esiste in memoria.
$finestra.Add_ContentRendered({
  try { Set-Content -Path $pronta -Value '1' -Encoding ASCII } catch {}
})

# Resta finche' c'e' il file di guardia, e comunque non piu' di tre minuti: se
# l'aggiornamento va storto e nessuno torna a cancellarlo, se ne va da solo
# invece di restare appeso sopra a tutto per sempre.
$scadenza = (Get-Date).AddMinutes(3)
$battito = New-Object System.Windows.Threading.DispatcherTimer
$battito.Interval = [TimeSpan]::FromMilliseconds(250)
$battito.Add_Tick({
  if (-not (Test-Path $guardia) -or (Get-Date) -gt $scadenza) {
    $battito.Stop()
    try { Remove-Item $pronta -Force -ErrorAction SilentlyContinue } catch {}
    $finestra.Close()
  }
})
$battito.Start()

[void]$finestra.ShowDialog()
`

  return ps
}

/**
 * Una frase dentro a un attributo XAML, e in ASCII.
 *
 * Le frasi arrivano tradotte, e una traduzione porta con se' apostrofi
 * tipografici e lettere accentate: scritte cosi' nello script diventerebbero
 * caratteri a caso sulla tabella ANSI di chi lo legge (vedi sopra). Come
 * riferimenti numerici XML restano ASCII nel file e tornano giuste nella
 * finestra.
 */
function xml(valore: string): string {
  return valore.replace(/[&<>"]|[^\x20-\x7e]/gu, (c) => `&#${c.codePointAt(0)};`)
}

/** Una stringa come la scriverebbe PowerShell, apici singoli raddoppiati. */
function citazione(valore: string): string {
  return `'${valore.replace(/'/g, "''")}'`
}

/**
 * Accende il guardiano e aspetta che dica di essere a schermo.
 *
 * Vero se ce l'ha fatta. Falso su ogni altra strada — script che non parte,
 * PowerShell bloccato, finestra che non si dipinge entro due secondi e mezzo —
 * e in quel caso chi chiama torna alla targa dentro all'applicazione.
 */
export async function avviaTargaEsterna(
  versione: string,
  titolo: string,
  sotto: string
): Promise<boolean> {
  const { pronta, guardia } = percorsi()
  try {
    // Puliti prima: un `targa-pronta` avanzato da un tentativo di ieri
    // risponderebbe di si' per un guardiano che non e' mai partito.
    rmSync(pronta, { force: true })
    // Il file di guardia c'e' da subito, altrimenti il guardiano nasce, non lo
    // trova, e si chiude al primo battito.
    writeFileSync(guardia, String(Date.now()))

    const { script } = percorsi()
    writeFileSync(script, scriptTarga(versione, titolo, sotto, pronta, guardia), 'ascii')
    const figlio = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script],
      // `detached` perche' deve restare in piedi quando questo processo muore;
      // `windowsHide` perche' senza, per un istante, si vede la finestra nera
      // della console — proprio la cosa che tutto questo esiste per evitare.
      { detached: true, stdio: 'ignore', windowsHide: true }
    )
    figlio.unref()

    const scadenza = Date.now() + 2500
    while (Date.now() < scadenza) {
      if (existsSync(pronta)) return true
      await new Promise((r) => setTimeout(r, 80))
    }
  } catch {
    // Nessuna riga da scrivere da nessuna parte: il guardiano e' un di piu', e
    // il suo fallimento non e' un difetto dell'aggiornamento.
  }
  // Non ce l'ha fatta: si toglie il file di guardia, cosi' un guardiano
  // partito in ritardo si chiude da solo invece di comparire a sorpresa.
  fermaTargaEsterna()
  return false
}

/** C'e' un guardiano acceso adesso. Letto all'avvio, per non coprirlo due volte. */
export function targaEsternaViva(): boolean {
  try {
    return existsSync(percorsi().guardia)
  } catch {
    return false
  }
}

/** Lo congeda: cancellato il file di guardia, si chiude entro un battito. */
export function fermaTargaEsterna(): void {
  try {
    const { pronta, guardia } = percorsi()
    rmSync(guardia, { force: true })
    rmSync(pronta, { force: true })
  } catch {
    // Se il file non si cancella il guardiano se ne va lo stesso, alla sua
    // scadenza. Tre minuti di finestra di troppo sono meglio di un errore.
  }
}

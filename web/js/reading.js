function readingSet(id, number, shuffle) {
  const bank = {
    "how-to-play": `What score wins a standard race?|100|50|150|200
When can you spend a multiplier?|After seeing the level|Before spinning|After reading the word|After scoring
What does Shield give on a miss?|Half the points|An extra turn|Full points|Five seconds
Which reward scores immediately?|Free 5|Shield|2x|3x
How many words belong to each level?|1,400|100|700|11,200
Which level gives 8 points?|Extremely Hard|Normal|Hard|Impossible
How long does Normal allow?|20 seconds|15 seconds|25 seconds|30 seconds
What do you pick after reading a word?|Its meaning|Its origin|Its spelling|Its syllable count
Which levels appear most often by default?|Easier ones|Harder ones|All equally|Only Normal`,
    "modes-overview": `Which mode has two teams of two?|2 vs 2|Online only|Solo|1 vs 1
Where do you pick the player count?|Play|Settings|Marketplace|Credits
Which mode lets you set wheel colors?|Custom|Default Solo|Default 1 vs 1|Default 2 vs 2
Which switch flips the odds?|Extreme|Infinite|Solo|Online`,
    "names-colors": `How long can a name be?|16 characters|8 characters|32 characters|64 characters
Which colors must opposing sides avoid?|Look-alike colors|Bright colors|Hex colors|Presets
How many preset colors are offered?|16|4|8|24
Which controls mix red, green and blue?|RGB sliders|Time settings|Name styles|Score cards`,
    "turn-order": `Which numbers can be drawn to decide who starts?|0–9|1–6|1–10|0–99
Where is turn order on phones?|Players tab|Settings|Top toolbar|Play menu
Who gets highlighted?|Current player|Highest scorer|Last winner|Host only
Who is skipped?|A resigned player|The first player|A new player|The leader`,
    solo: `What does Solo report at the finish?|Turns taken|Team average|Draw offers|Opponent score
What is the Solo target?|100 points|10 turns|50 points|100 turns
Which action is unavailable in Solo?|Offer a draw|Earn points|Take a turn|Reach the target`,
    "1v1": `What makes a draw official?|The other player accepts|One player asks|Scores match|Time runs out
How many screens do the two players share?|One|Two|Three|Four
What appears on each card?|Power-ups|Room password|Team average|Invite link`,
    "2v2": `Where are combined scores shown?|Team Scoreboard|Player leaderboard|Turn list|Settings
Who resigns when you select Resign?|Only you|Your team|Everyone|The other team
Who receives a draw offer?|Everyone|Your teammate only|The leader only|Just opponents`,
    custom: `Where do you edit team names?|Teams|Colors|Time|General
What is the maximum Infinite heart count?|10|3|5|100
What does an ODS filter import read?|First column of the first sheet|Last row|Every sheet|Second column
Which tab changes the wheel palette?|Colors|Teams|Time|General
Which level gets the most time here?|Very Easy|Normal|Impossible|Very Hard
What can catch a 1 used instead of an i?|Digit and symbol swaps|Case matching|Ignoring accents|Ignoring spaces
How are TXT filters separated?|One per line|Commas|Tabs|Semicolons
What happens to Infinite progress on a lost heart?|It shrinks|It grows|It resets to full|It flashes a number
What can you export before starting?|Your configuration|A final score|An invite key|A turn replay`,
    infinite: `How many hearts do you normally start with?|3|1|5|10
What happens when time runs out?|Lose a heart|Gain a heart|Lose all hearts|Replay for free
What ends Solo Infinite?|Losing the last heart|Scoring 100|Ten turns|A draw
What happens to a player with no hearts in 2 vs 2?|Skipped|Promoted|Given a turn|Given a Shield
Which standard goal disappears?|100 points|Three hearts|Ten rounds|Five wins`,
    extreme: `What changes in Extreme?|Level odds|Word list|Points per level|Time per level
Which level takes Very Easy’s usual odds?|Impossible|Hard|Easy|Normal
What happens to Easter egg odds?|Stay the same|Double|Halve|Drop to zero
Which list supplies Extreme words?|Default list|Custom imports only|A shorter list|A new online list`,
    online: `Which connection supports shared internet rooms?|WebSockets|Bluetooth|USB|Infrared
Which key changes Extreme color for guests?|E|X|G|F
Who follows the room rules?|Everyone|Only guests|Only the host|Only new arrivals`,
    general: `What does Reduce motion blur skip?|Wheel animation|Question timers|All questions|Scoring
Which scheme is pure black?|OLED|Yaru|Custom orange|Extreme
What is the default audio volume?|50%|25%|75%|100%
Which fit shows the entire image?|Contain|Cover|Crop|Stretch
What is the largest text scale?|150%|100%|125%|200%
Which shortcut toggles Extreme color on a PC?|Ctrl+E|Ctrl+I|Ctrl+B|Ctrl+U
Which setting selects one glass color?|Tinted|Clear|Default|Cover
How long is the looping preview segment?|15 seconds|5 seconds|30 seconds|60 seconds
What does turning off sampling compression do?|Samples every pixel|Removes the picture|Stops audio|Crops the wallpaper
Which font is bundled for offline use?|Fira Code|Arial|Helvetica|Segoe UI
What happens to volume when audio is disabled?|Saved for later|Reset to zero|Reset to half|Set to maximum
Where are preferences saved?|On your device|On a relay|In a public account|On GitHub
Which scheme uses Ubuntu orange?|Yaru|OLED|Extreme|PlayGloss
What is the maximum blur?|10|5|15|100
Which button opens Settings?|Gear|Storefront|Moon|E`,
    marketplace: `Which icon opens Marketplace?|Storefront|Gear|Moon|Wheel
What saves a preset without applying it?|Add as a profile|Apply|Play|Export artwork
How do you use a preset immediately without saving a profile?|Apply|Add as a profile|Import filters|Reorder
What can you browse beside configurations?|Wallpaper sites|Private rooms|Player passwords|Match logs
Which action both saves and activates a preset?|Apply and add this as a profile|Apply only|Reset|Delete`,
    profiles: `What format backs up Settings?|JSON|TXT|CSV|PNG
What do artwork references point to?|Device-local files|Cloud albums|Shared invitations|Online accounts
How do you move artwork between devices?|Export it separately|Copy a name|Share a score|Reset Settings
What can you omit when naming a profile?|Description|Profile name|Every setting|Save action
Where else can you reorder saved profiles?|Marketplace|Leaderboard|Join screen|Turn list
Which panel saves Custom Mode profiles?|General or Advanced|Audio|About|Privacy`,
    profile: `What travels to online rooms?|Smaller previews|Original files|Audio tracks|File paths
How is a square import positioned?|Centered|Top left|Bottom right|Randomly
What color fills transparency in JPG exports?|White|Black|Blue|Red
Where is local artwork edited with Custom rules?|Teams|Time|About|Colors only
What does an SVG export embed?|Raster crop|Audio|Original video|External URL
How much animated artwork loops?|First 15 seconds|Last second|First minute|Whole file always
What restores the imported media file on export?|Original media|JPG|PNG|SVG
Where do browser guests import images?|Profile artwork|Turn order|Game history|Audio settings`,
    modes: `Who must switch on an optional mode?|The player|The installer|A timer|The relay
Where do hosts select the online mode?|Host a game|About|Join a game|Credits
Which switch can be on or off?|Infinite|Solo score|Turn order|Team name`,
    advanced: `What must probabilities total?|100%|90%|99%|110%
How many custom questions are allowed?|1,000|10|128|10,000
What is the initial wheel chance for a new reward?|0%|1%|5%|10%
Which format saves the entire configuration?|JSON|CSV|ODS|PNG
How many decimals can probabilities use?|Up to two|None|Up to four|Only three
Where does Advanced appear?|Before Teams|After Credits|Inside Audio|Under About
Which spreadsheet type imports word lists?|ODS|PDF|ODT|SVG
What is the largest custom choice count?|4|2|3|8`,
    "play-online": `What is the initial LAN hosting setting?|Off|On|Guests only|Automatic
Which setting enables internet host setup?|Advanced Mode|Infinite|Extreme|Custom colors
What do guests need with both switches off?|Invite|Admin account|Installer key|Host settings file`,
    about: `Where can you find the version?|Bottom of Settings|Top of Play|Turn list|Room lobby
What appears beside version information?|Copyright|Player score|Password|Room limit`,
    host: `Which connection needs the native app to host?|LAN|Shared internet|Browser internet|WebSocket relay
Which setting stops arrivals mid-game?|Lock room|Hide artwork|Copy link|Change theme
What is the default for late joining?|On|Off|Hosts only|Only after a draw
When do late Kahoot-like arrivals answer?|Next question|Previous question|After the podium|Immediately on old rounds
Where do you open a vacant Traditional seat?|Manage room seats|Colors|Audio|Profile
What can nearby Android guests connect to?|Your hotspot|Your clipboard|Your camera|Your profile
Which control shares the invite URL?|Copy link|Lock room|Resign|Play preview
Where are mobile spectator controls?|Room settings|About|Players tab only|Credits`,
    signaling: `What should you share privately?|Full invite or QR code|Service password|Your IP log|Your settings backup
What if the host disconnects?|Create a new room|Wait for a vote|Reuse the old host socket|Change colors
What can a disconnected guest reuse while the room is open?|Same invite|Host credentials|Old score|A new service
What should stay open?|Host app or tab|Camera|Marketplace|Settings backup
Which protocol does the shared service use?|WebSockets|Bluetooth|FTP|Email
What does a custom service use for connections?|WebRTC|USB|AirDrop|NFC
Where do you select Use defaults?|Internet hosting|Profile|Audio|Teams
What happens if the shared relay fails?|PlayGloss stops connecting|Switches to direct automatically|Reveals the key|Starts LAN automatically`,
    spectator: `Which layout is the default?|Traditional|Kahoot-like|Blooket-like|Team only
Which team gets the next automatic assignment?|Smallest|Largest|Leading|Oldest
How many teams must connect to start Team play?|At least two|One|Four|Eight
What is the internet player limit?|128|30|64|256
How many seats do new internet rooms start with?|30|10|50|128
What starts a streak?|Three correct in a row|Two joins|One spin|Five seconds
How many finishers fit on the podium?|Up to three|Up to five|Ten|All 128
How long is a custom question with tiers off?|20 seconds|10 seconds|30 seconds|60 seconds
What changes scores based on speed?|Timed Scores|Difficulty Tiers|Preview Question|Team size
What can guests play in the lobby?|Gloss Flight|Infinite|Gold Hunt rounds|Solo wheel
Which key flies through pipes?|Space|Enter|E|Shift
What is shared when Difficulty Tiers is on?|Tier and time limit|Exact question|Player name|Answer selection
How are power-ups configured initially?|Off|Unlimited|One per second|Host only
Who answers in Team mode?|Each player|Captain only|Host only|Smallest team only`,
    "blooket-like": `How many chests can you choose from?|3|2|4|5
What should you do at Hooked!?|Reel in|Cast again|Change games|Choose a chest
What improves the odds of heavier fish?|Better lures|More gold|More guests|New wallpaper
How long is the wait after a miss?|3 seconds|1 second|10 seconds|30 seconds
What breaks a tie?|Quiz points|Player name|Join order|Host vote
Which rewards are disabled in both games?|Power-ups|Gold|Fish|Chests
Where do you edit gold reward odds?|Chest Loot|Fishing Loot|Teams|Leaderboard
How many guests are required to start?|At least one|At least two|At least four|Exactly thirty
Which color marks correct answers?|Green|Red|Orange|Purple`,
    join: `Which invite works across networks?|Internet|LAN only|Local Solo|Offline
What must LAN players share?|Host network|Team color|Password manager|Device
What can you scan instead of pasting a link?|QR code|Player name|Leaderboard|Score
Who grants required approval?|Host|First guest|Device maker|Another team
Where do Traditional guests change color?|Player color|Room lock|About|Turn list`,
    connection: `What does open Wi-Fi omit?|Password|Network|Host|Lobby
Which network requires signing in on a web page?|Login-page network|Open Wi-Fi|Offline mode|USB
What can guests scan for password Wi-Fi?|Wi-Fi QR code|Score card|Profile|Lobby title
Where are network details shown?|Lobby Connection section|Credits|About|Turn list`,
    safety: `Where is the invite key kept?|URL fragment|Page title|Player name|QR reader history
When does clipboard reading occur?|On Paste link|On startup|Every turn|When closing
How long is the camera used?|While scanning preview is open|Whole game|First minute|Until restart
Who can see connecting IPs on the shared relay?|Cloudflare|Every guest|Only the winner|All spectators
Which connection can expose player IPs to one another?|Direct WebRTC|Offline play|Solo|Shared encrypted relay
Who sees the effect of hiding artwork?|Everyone in the room|Host only|New players only|One team
Who applies custom name filters?|Host|Guest camera|Browser store|Scoreboard`,
    overview: `Where are installers listed?|Releases|Marketplace|Play|Profile
Which key changes window mode?|F11|F1|Space|E
How do desktop apps open by default?|Resizable window|Full screen only|Minimized|Fixed square
What is an alternative to installing?|Play in a browser|Download the word list|Run a relay|Install a font
Where can you change the startup mode?|Settings|Lobby|Leaderboard|Credits`,
    windows: `Which installer extension is used?|.exe|.apk|.deb|.dmg
Which build suits most PCs?|64-bit|32-bit|16-bit|8-bit
Why might Windows display a warning?|Unsigned app|Question count|Wrong theme|Network speed
Where can you launch the installed game?|Start menu|Control Panel only|BIOS|Recycle Bin`,
    macos: `Which disk image do you mount?|DMG|APK|RPM|EXE
Where should you drag PlayGloss?|Applications|Trash|Library only|Pictures
Which graphical tool opens the app?|Finder|Explorer|Play Store|Settings only
Where is Open Anyway located?|Privacy & Security|Displays|Network|Sound`,
    linux: `Which package fits Ubuntu?|.deb|.rpm|.apk|.exe
Which tool installs the RPM in the guide?|dnf|apt|brew|pip
Which architecture do native packages target?|64-bit Intel and AMD|32-bit only|ARM only|PowerPC
Which option helps without FUSE?|--appimage-extract-and-run|--version|--help|--fullscreen
What replaces 0.x.x in commands?|Downloaded version|Player score|IP address|User name`,
    android: `Which file installs PlayGloss?|APK|DMG|RPM|EXE
Which Android version is the minimum?|7.0|4.0|10.0|12.0
What permission can you turn off after installing?|Unknown sources|Audio|Camera|Location
What should stay open while hosting?|Host app or tab|File manager|Downloads|Camera`,
    ios: `Which browser does the guide use?|Safari|Edge|Firefox|Opera
Which action installs the web app?|Add to Home Screen|Copy link|Print|Save PDF
When is offline play available?|After the first visit|Only before installing|After ten games|Never
Which menu contains the install action?|Share|History|Tabs|Bookmarks`,
    privacy: `Which activity makes no network requests?|Offline games|Joining a room|Internet hosting|Using a relay
Where does full-size artwork remain?|On your device|Relay storage|Public profile|Host archive
What do online rooms receive?|Encrypted silent previews|Original audio|Full-size files|Camera history
Which file contains the full policy?|PRIVACY.md|LICENSE|CREDITS.md|index.html
Where are room previews kept?|Session memory|Public gallery|Cloud backup|Downloads`,
    license: `Which license covers PlayGloss?|MIT|Apache 2.0|GPL|SIL
Where are third-party attributions?|Credits|Modes|Play|Settings backup
How is PlayGloss distributed?|Free and open source|Subscription|Paid trial|Closed beta`,
    credits: `Where do word meanings come from?|Princeton WordNet|Player votes|Marketplace|Relay
Which license covers the bundled fonts?|SIL Open Font License|MIT|GPL|Apache
Which file lists third-party materials?|CREDITS.md|PRIVACY.md|index.html|sw.js
Which tools process media locally?|Mediabunny and omggif|WordNet and Lato|GitHub and Cloudflare|Fira Code and JetBrains Mono
Who decides which features to build?|PlayGloss Contributors|Font designers|Hosting provider|Wallpaper sites
What must copies include under MIT?|Copyright and permission notices|Player list|Installers|A paid subscription
Which years appear in the MIT notice?|2026-2027|2020|2024|2030
What warranty does MIT provide?|None|One year|Lifetime|Thirty days`,
    rules: `What does a successful retry earn?|Half a point|One point|Two points|Zero
How many choices does each question offer?|Four|Two|Three|Five
What happens after two misses?|Move on for zero|Restart everything|Lose a point|Third attempt
When can you review both attempts?|After the last section|Before starting|After installing|Only in Settings`
  };
  const rows = bank[id.split("/")[1]].split("\n");
  let seed = number * 1009 + id.length;
  function permute(list, random) {
    for (let i = list.length - 1; i; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const selected = permute(rows, random).slice(0, Math.max(2, Math.floor(rows.length * .75)));
  const questions = selected.map(row => {
    const [prompt, ...choices] = row.split("|"), answer = choices[0];
    permute(choices, random);
    if (shuffle("choices")) permute(choices, Math.random);
    return { prompt, answer, choices, attempts: [] };
  });
  return shuffle("questions") ? permute(questions, Math.random) : questions;
}
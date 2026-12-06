// "How the App works": an App-only Wiki page that answers the questions members ask Tulip most about the App itself
// (is it a torrent, do I share anything, do I need a VPN, why it no longer uses rclone). It is not part of the site's Wiki,
// so the Wiki sync (scripts/sync-app-wiki.js in the site repo) never overwrites it. Wording approved by George 2026-12-06.
export const HOW_ID = 'app-how-it-works';

const TEXT = {
  en: ['How the App works', [
    ['Is it a torrent? Do I share anything?', 'No. The App downloads each file straight from the ARMGDDN download server over an encrypted connection, like a normal web download. It does not use torrents or peer-to-peer, and it never uploads or shares your files with anyone.'],
    ['Do I need a VPN?', 'No. The App works without one. If you use a VPN, downloads still work but may be slower.'],
    ['Why did ARMGDDN move from rclone to its own App?', 'The App\'s own downloader is faster and more reliable: it downloads several parts of a file at once, picks up where it stopped after a pause or a dropped connection, checks every file when it finishes and repairs only the damaged parts instead of the whole download.'],
    ['Where do my games go?', 'Into the download folder you chose in Settings. After a download finishes, the App can extract it for you and shows the install steps on the download card.']]],
  fr: ['Comment fonctionne l\'App', [
    ['Est-ce un torrent ? Est-ce que je partage quelque chose ?', 'Non. L\'App télécharge chaque fichier directement depuis le serveur de téléchargement ARMGDDN via une connexion chiffrée, comme un téléchargement web normal. Elle n\'utilise ni torrent ni pair-à-pair, et n\'envoie ni ne partage jamais vos fichiers avec qui que ce soit.'],
    ['Ai-je besoin d\'un VPN ?', 'Non. L\'App fonctionne sans. Si vous utilisez un VPN, les téléchargements fonctionnent quand même mais peuvent être plus lents.'],
    ['Pourquoi ARMGDDN est passé de rclone à sa propre App ?', 'Le téléchargeur de l\'App est plus rapide et plus fiable : il télécharge plusieurs parties d\'un fichier à la fois, reprend là où il s\'était arrêté après une pause ou une coupure, vérifie chaque fichier à la fin et ne répare que les parties abîmées au lieu de tout le téléchargement.'],
    ['Où vont mes jeux ?', 'Dans le dossier de téléchargement choisi dans les Paramètres. Une fois le téléchargement terminé, l\'App peut l\'extraire pour vous et affiche les étapes d\'installation sur la carte du téléchargement.']]],
  es: ['Cómo funciona la App', [
    ['¿Es un torrent? ¿Comparto algo?', 'No. La App descarga cada archivo directamente del servidor de descargas de ARMGDDN por una conexión cifrada, como una descarga web normal. No usa torrents ni P2P, y nunca sube ni comparte tus archivos con nadie.'],
    ['¿Necesito una VPN?', 'No. La App funciona sin ella. Si usas una VPN, las descargas siguen funcionando, pero pueden ir más lentas.'],
    ['¿Por qué ARMGDDN pasó de rclone a su propia App?', 'El descargador propio de la App es más rápido y fiable: descarga varias partes de un archivo a la vez, sigue donde se quedó tras una pausa o un corte, comprueba cada archivo al terminar y repara solo las partes dañadas en lugar de toda la descarga.'],
    ['¿Dónde van mis juegos?', 'A la carpeta de descargas que elegiste en Ajustes. Cuando termina una descarga, la App puede extraerla por ti y muestra los pasos de instalación en la tarjeta de la descarga.']]],
  'pt-BR': ['Como o App funciona', [
    ['É torrent? Eu compartilho alguma coisa?', 'Não. O App baixa cada arquivo direto do servidor de downloads da ARMGDDN por uma conexão criptografada, como um download normal da web. Ele não usa torrent nem P2P, e nunca envia nem compartilha seus arquivos com ninguém.'],
    ['Preciso de VPN?', 'Não. O App funciona sem. Se você usa VPN, os downloads continuam funcionando, mas podem ficar mais lentos.'],
    ['Por que a ARMGDDN trocou o rclone pelo próprio App?', 'O downloader do App é mais rápido e confiável: baixa várias partes de um arquivo ao mesmo tempo, continua de onde parou depois de uma pausa ou queda de conexão, verifica cada arquivo no final e repara só as partes danificadas em vez do download inteiro.'],
    ['Para onde vão meus jogos?', 'Para a pasta de downloads escolhida em Configurações. Quando um download termina, o App pode extrair para você e mostra os passos de instalação no cartão do download.']]],
  de: ['So funktioniert die App', [
    ['Ist das ein Torrent? Teile ich etwas?', 'Nein. Die App lädt jede Datei direkt vom ARMGDDN-Downloadserver über eine verschlüsselte Verbindung, wie ein normaler Download im Web. Sie nutzt weder Torrents noch Peer-to-Peer und lädt deine Dateien nie hoch oder teilt sie mit anderen.'],
    ['Brauche ich ein VPN?', 'Nein. Die App funktioniert ohne. Mit einem VPN funktionieren Downloads trotzdem, können aber langsamer sein.'],
    ['Warum ist ARMGDDN von rclone auf eine eigene App umgestiegen?', 'Der eigene Downloader der App ist schneller und zuverlässiger: Er lädt mehrere Teile einer Datei gleichzeitig, macht nach einer Pause oder einem Verbindungsabbruch dort weiter, wo er aufgehört hat, prüft am Ende jede Datei und repariert nur die beschädigten Teile statt des ganzen Downloads.'],
    ['Wohin kommen meine Spiele?', 'In den Download-Ordner, den du in den Einstellungen gewählt hast. Nach dem Download kann die App ihn für dich entpacken und zeigt die Installationsschritte auf der Download-Karte.']]],
  ru: ['Как работает App', [
    ['Это торрент? Я что-то раздаю?', 'Нет. App скачивает каждый файл напрямую с сервера загрузок ARMGDDN по зашифрованному соединению, как обычная загрузка из интернета. Торренты и P2P не используются, и ваши файлы никогда никуда не отправляются и никому не раздаются.'],
    ['Нужен ли VPN?', 'Нет. App работает без него. С VPN загрузки тоже работают, но могут быть медленнее.'],
    ['Почему ARMGDDN перешёл с rclone на своё App?', 'Собственный загрузчик App быстрее и надёжнее: он качает несколько частей файла одновременно, продолжает с того же места после паузы или обрыва связи, проверяет каждый файл в конце и чинит только повреждённые части, а не всю загрузку.'],
    ['Куда попадают мои игры?', 'В папку загрузок, выбранную в Настройках. Когда загрузка завершится, App может распаковать её за вас и покажет шаги установки на карточке загрузки.']]]
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// The page in the App's language (English when that language has no text here).
export function howItWorks(lang = 'en') {
  const [title, qa] = TEXT[lang] || TEXT.en;
  return { id: HOW_ID, title, html: qa.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('') };
}
export const HOW_IT_WORKS = howItWorks('en');
export const HOW_LANGS = Object.keys(TEXT);

// The App-only page goes second, right after the Wiki's first page (which stays the page the Wiki opens on). Never doubled.
export function withHowItWorks(sections, lang = 'en') {
  const list = Array.isArray(sections) ? sections.filter((s) => s && s.id !== HOW_ID) : [];
  return [...list.slice(0, 1), howItWorks(lang), ...list.slice(1)];
}

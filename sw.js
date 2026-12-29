// Each release installs as a unit. An interrupted update leaves the previous
// HTML and its matching bundles intact. City recordings survive all upgrades.
const SHELL_PREFIX = 'gullylingo-shell-'
const SHELL_CACHE = SHELL_PREFIX + '50c852df0e255367'
const POCKET_CACHE = 'gullylingo-pocket-v1'
const SHELL_FILES = [
  './index.html',
  './mohan/index.html',
  './manifest.webmanifest',
  './kettle.svg',
  './icon-192.png',
  './icon-512.png',
  "./assets/index-BW5z6tK2.js",
  "./assets/index-DLlR0hPc.css",
  "./assets/modulepreload-polyfill-BnyTyFZV.js",
  "./assets/lens-DtdS8a6f.js",
  "./assets/PocketPanel-BjAgd44B.js",
  "./assets/listen-first-BSbSyXhd.js",
  "./assets/street-words-DeNpoDYR.js",
  "./assets/study-audio-7YiLD-Wn.js",
  "./assets/VoiceLabPanel-DV34qnA2.js",
  "./assets/revealDetails-XtqREUNO.js",
  "./assets/vendor-dialogue-D4BynXQa.js",
  "./assets/quiet-voices-Q84cY3u6.js",
  "./assets/quiet-voices-CFdifjq_.css",
  "./assets/Walk-CV-TVSBq.js",
  "./assets/Walk-B016yR_9.css",
  "./assets/MenuScannerModal-B_8HKxej.js",
  "./assets/BillCheck-CPPn1UYm.js",
  "./assets/scroll-D7dEzrKu.js",
  "./assets/scroll-BN0Upuuy.css",
  "./assets/index-B-mU_cw7.js",
  "./assets/index-zz9ApETi.css",
  "./assets/anek-bangla-BsKHBRAw.woff2",
  "./assets/anek-devanagari-4L1RH8jv.woff2",
  "./assets/anek-gujarati-yaDGd7JL.woff2",
  "./assets/anek-gurmukhi-dUZF3c96.woff2",
  "./assets/anek-kannada-LCRo4Jvl.woff2",
  "./assets/anek-malayalam-BUj1Rz0l.woff2",
  "./assets/anek-odia-Dqw7vbCp.woff2",
  "./assets/anek-spoken-BcHpUHDy.woff2",
  "./assets/anek-tamil-BBkE8ozJ.woff2",
  "./assets/anek-telugu-CwPj3dTg.woff2",
  "./assets/anek-text-Cx-C7lSu.woff2",
  "./assets/anek-title-CKZlUVoq.woff2",
  "./assets/chai-glass-132-CAxtbB-M.webp",
  "./assets/chai-glass-248-Dm6nAfoj.webp",
  "./assets/chai-glass-C4-DqPwm.webp",
  "./assets/marks-Ch8hTIsT.svg",
  "./assets/meter-192-Bc7Hg2oR.webp",
  "./assets/meter-420-ByiKb3bx.webp",
  "./assets/sign-bangla-BhgqD2R3.woff2",
  "./assets/sign-devanagari-HrJOrHqT.woff2",
  "./assets/sign-gujarati-D1Xti03J.woff2",
  "./assets/sign-gurmukhi-DLbHbQW1.woff2",
  "./assets/sign-kannada-BRqrsQa5.woff2",
  "./assets/sign-malayalam-DxCrQwTr.woff2",
  "./assets/sign-odia-weDqJ1se.woff2",
  "./assets/sign-tamil-BbCu7wF9.woff2",
  "./assets/sign-telugu-BglAcG25.woff2",
  "./assets/street-bangla-ZiD4yJSA.woff2",
  "./assets/street-devanagari-C8iHGz91.woff2",
  "./assets/street-gujarati-Dl_G_bdy.woff2",
  "./assets/street-gurmukhi-D3CJ5eR9.woff2",
  "./assets/street-kannada-AjD8xdWO.woff2",
  "./assets/street-latin-DwPlaa-3.woff2",
  "./assets/street-malayalam-BPUj5MYn.woff2",
  "./assets/street-odia-W14Arhvg.woff2",
  "./assets/street-tamil-BTeh0PTY.woff2",
  "./assets/street-telugu-BMYLNyKT.woff2",
  "./assets/strip-300-CU0VtA4g.webp",
  "./assets/strip-547-C1ioebk8.webp"
]
const root = new URL('./', self.location.href)
const appShell = new Set(SHELL_FILES.map(file => new URL(file, root).href))

// The recorded orders and the dub are only wanted in Street practice and Dubbing.
// Stable URLs can outlive the recording. Migrate only exact matches and never
// let an unavailable dub prevent the Hindi conversation from working offline.
const practiceHashes = { "chai-ask.wav":"260494bf82ff781ad413174d97971ece1ac315bd247fd2f6b2e036f119786fe4","chai-change.wav":"a2623b076676dfb6b87e071ba63b0d81dbe302577b02c9b86b134a58bf2bd22e","chai-confirm.wav":"d7bfead03c1258a17ab068efe75306773e8ffc95be767e78baf2cf5f975306a4","chai-total.wav":"b0c228f090aad2252cb67ca760b0fadf3faec6f0649d022222f20a9608228b76","chai-source-hi.wav":"42946d40513462f0acdf1264058033ee970ebfc871608463f3de66755e9020f4","chai-dub-ta.wav":"d803faf6c2dbf5dce10447d7e38eeecc9fe97dbb47eff0356b8522a692bd936d","chai-split-ask.wav":"fd99e94c2e5cb52a6de48a87b7fe916397c199a7a8244f0b01ed3a62920750f5","chai-split-change.wav":"2649b2e31aae7dae8c4e7cc33ab7b05630c0434bb030db50b6b9ceb2dad98c66","chai-split-confirm.wav":"af5baaad05b8aa96af4f9ee734fd5d951ca4e61966bc1a730b59be907d42e61f","chai-both-ask.wav":"12c93feb7f082ce8fb2d93f08436718803b31579d20f3d4ac802c9e5b872cd03","chai-both-change.wav":"5345b5bd9eefb2815d1ca9d89d4576b5ef96310c3295a040ef9ed0bd47ee9cd1","chai-both-confirm.wav":"a1abcb2fb482f4608ac5153fe5403e5be921d9c86753fb4875f87ca631a32dbe","chai-check-bill.wav":"8c2496052e4af88eedbc0b08f545f753c6b52b5f420f96639d4352aecc5263c6","bill-mr-both-ask.wav":"c2e2fd695ff8dd97b7d326ecbc9c502c0df045774f495a2b790872ce45f0ad74","bill-mr-both-change.wav":"7d96948bfff211ec90c7495e95d544de208d4f7fbff516198e22753f9cbbe791","bill-mr-both-confirm.wav":"961e8045debd0f3e7afdbc65d60415dee99fb7eea1d4c28b504a6fa61a123fb4","bill-mr-one-ask.wav":"ca69e50c6489d553d24a81ae616ed800d47d9981aa8d37e9f7735819e484503a","bill-mr-one-change.wav":"7f0d803959b5dc3e84d4f8472582f733cb6dbdac25bc6dafeaa24855bf6e2976","bill-mr-one-confirm.wav":"cb41811f544039cdd58f2062ebedc9c4f7ed83ce45622b733b4240ec836cdef1","bill-mr-one-total.wav":"504439c5d99f7634998a2f97b3490cba8bda0c164f1ab2b46c9cc6b40035a17c","bill-mr-split-ask.wav":"14eafb21d2cbaa04ac334f31360c6f2953460e121df33c75f57a6cc818f69c29","bill-mr-split-change.wav":"3d96ad90b573805fd969316a3876a11e0aa211c326873235af98e00d6b24e391","bill-mr-split-confirm.wav":"9c98655dc7a22506dbe73c357d99826288fe7a3ad28b161fbbd02f1b09f7781a","bill-mr-check-bill.wav":"4a59e40afaa4e1c05073520fcbb31b5faaef2f07c88771c7e3f749bc585d3dff","bill-ta-both-ask.wav":"cce127d79f521d0176b9e879d389f1752364270711e6640579de7d31c20d50d7","bill-ta-both-change.wav":"3c109789a86186c7cc240fc6c8d5d7b9a6bcac03e24307dd25c415f5cbac7924","bill-ta-both-confirm.wav":"87e87495b2bc19669d1a647577a645d2c457279cc2a0e0ab88798ee0f2f3c764","bill-ta-one-ask.wav":"bbbee63a31fcc2d00c729a6bde48f1963de2055b2491e805607a7283a5e45141","bill-ta-one-change.wav":"b23157386985dfc0b8049ccb06b8ee7cd7cfaf91352c4c28bbe139df758b4628","bill-ta-one-confirm.wav":"6e6da3fae46ad59348927ca3c541e8eef9976b7f58dbbd96dacb7aa5fe25396e","bill-ta-one-total.wav":"8db14b6d97d8b8094aedc78eefce361df9551ab61d8456d534ce6d400a23db71","bill-ta-split-ask.wav":"9e7f7d61050f258624c6006e186fdbec6b0b8e63087ddf128bdbb04d9aff9149","bill-ta-split-change.wav":"f15aee1f6d089ce4af556a2a315766b09f14764cf68a8d5f8a48807fb3cd2bc8","bill-ta-split-confirm.wav":"24f3a92aadc35931d425fed2fded7039844288678b76a18b5beb9dbb3e15e437","bill-ta-check-bill.wav":"be4f8582aef4942985e4d42c9e86f5e2071b25119bfa38cca85608ff3cda255c","bill-te-both-ask.wav":"9fb195821917a7b372b0620573b98a2b98546bc8d20947a3b8ea649a251a2ee6","bill-te-both-change.wav":"4a2dc17adfb0070a37752936905bf36278c2694d171b5041bd61ffe560517fe8","bill-te-both-confirm.wav":"1e2178f1fc43141610c1a435189ce5d71d8489c34d1312929846bfd4f3504de2","bill-te-one-ask.wav":"abc9ed5fc9a26a53ad0423caafa5fce622cdcdf29e2e0557387ff6493c18f69d","bill-te-one-change.wav":"6205e72b12ad57ce6124776d7f7111fdd943ecbdf2dd8f7e2b187a5d26df985e","bill-te-one-confirm.wav":"240819314290dca1ad7b10dd48745944cbb1a24d0ca457e09db757cca8d46e00","bill-te-one-total.wav":"ff8869c7443f7cd25ea0f374ca54c7f96a88b6ac9cc7950f3d91ffdb41f6325f","bill-te-split-ask.wav":"504c110474b147b51b733dc971b9edf7bdceeb238a800805a9e5f350ff3aea7f","bill-te-split-change.wav":"d96afd3b4290da7194a7c9879564f68ec04925d7d24395c7d6c63304549ae55c","bill-te-split-confirm.wav":"8f48ac19d457858aa26ba3a470d78d5ca6b67810bde40a85b60aac4f3cf27ce2","bill-te-check-bill.wav":"25609162f33b1a5e8ec5e4b34305914c513e4fcdf2cbee6f21c3b5373477c2c4","bill-kn-both-ask.wav":"af9a1a5d7b49c529cf3f940fbb7f4336890309d6e9464f7f512106e2274de61c","bill-kn-both-change.wav":"bdb87a2ae9ec434fd8ada2b87fdfffc40396a18d05f1238d9f2343b6380ffcab","bill-kn-both-confirm.wav":"01189655b53a32ab3d2a41aaacc6ee216ce3578d7c0c08ab790b4eb8e3aba2e6","bill-kn-one-ask.wav":"6ea40cbfcf458bbcc1deb35de45feea46809f63d7cbc345c2d2cae91d9c1e6af","bill-kn-one-change.wav":"8895568795aaae7420564059a15e6736c654ebec10c75e0a4098e567d16f306a","bill-kn-one-confirm.wav":"53eb755ebc8bd76493ade077018f986a29017f8974826e5bfb1f3af4d3ce6367","bill-kn-one-total.wav":"6d814c253421016e3aa5f2549d2409782a2c4822b52b6d5ae1d1139ae73c41f1","bill-kn-split-ask.wav":"1d7fc4cce041c7c1919e6304a5a0692f79bc964251b9257922d1d669a96f8cd3","bill-kn-split-change.wav":"a127121515af4fc773867842290656c36a07a57f6b45cbb6df059d678a03acb9","bill-kn-split-confirm.wav":"955b63f20d7c3c347752cf41fd7f3f6eac3c93ffbb88c4e56519f43728bd9588","bill-kn-check-bill.wav":"c55923c6923061a1b46c1ac180ae82d272c4ff835be8b92886945d0fe411cb55","bill-ml-both-ask.wav":"6d3a78ede330b37b2a7e9ef1652464aa1cf14fde449b37d7470c2a1792bbfe1b","bill-ml-both-change.wav":"cb20076d502d6cb6e6aea991a43fca49bde98f48eef4efa3ffb45a8164616dcd","bill-ml-both-confirm.wav":"a5e55b2b47812bf9b492735907f516c52a14d6c17cfc6b3e22b32209adc6cef8","bill-ml-one-ask.wav":"bf6958ae8a0277c2fc60696734d005670dbe0e53950295443e3199c8bf00da50","bill-ml-one-change.wav":"4a9c228502b0fb6f3532252a0287667ebdd708731d08eb45b82248e7f3d311b7","bill-ml-one-confirm.wav":"1f2bea566012aa89316f6a64b72457d2656382595af3a970564179a7f7c9b387","bill-ml-one-total.wav":"5599d762a158be9db4cacb739ef4f97de9553aa9bed001496acb46aaa2efbab7","bill-ml-split-ask.wav":"e67f76a7630b22ab7d3df78b36d57ebe51b647c36271a02778d55a3ffc0d8900","bill-ml-split-change.wav":"2e705b737fb8318826fc8b3279b26f169a1b4c65695fad9c3812006d4fbd2075","bill-ml-split-confirm.wav":"3d787fb5fd4c27487f4f2222da69cf5953e2643e244f012a61881c8c293bccfe","bill-ml-check-bill.wav":"dfb85ccca849be048778c364766d3890d93d5d8822a0d94041a27630cf9ad3e3","bill-bn-both-ask.wav":"fa1fc10b0e881a45b5a0f433e681ffce607e275b986e59929897324a77777535","bill-bn-both-change.wav":"8744f3ae4c6bf5d078e960aa4968ad32f3f9a62b4466787ab39e8cf61f10fd7f","bill-bn-both-confirm.wav":"b274b4916408ffd54d9c8adc6207f58019a13715afc729eee97233ec83c5393d","bill-bn-one-ask.wav":"e56e7e224fee4c4abf058898da4422bcb0b96780ba5812b3fc5fabcce5d280c0","bill-bn-one-change.wav":"0cc701fae7b8cf40a62267209c118a447995f0d348c542a5812dc70bcb7e05dc","bill-bn-one-confirm.wav":"b3878247862527065ac68d23d4ee5029601d5e7c9f63f8d30ebff0aa9579b20d","bill-bn-one-total.wav":"874ec99b130f75b7f1d950bca649cf80b796eb60ab4354ee1fbdffbf54cb778b","bill-bn-split-ask.wav":"e3ba884aca8cef9c420fd4b319b86de701616182298aa19ff1809d08259ddf2b","bill-bn-split-change.wav":"cefa792ae825a98c8ce5f1d4044db5ee5710b28b6b18d1bd2c0817cebebc609d","bill-bn-split-confirm.wav":"a0f1b5a0bc915882720cdbc5bbbe8c259b660afff40408424ae597d63606c892","bill-bn-check-bill.wav":"456061bff17df0aba1b530b7a3a03225b11c6ea4c799280bc2e02d9dec3f0e52","bill-gu-both-ask.wav":"3078c000552c8edf13a7f6ce5918c2ba78d88bc45c5e875bcd3091ddd5dc1a14","bill-gu-both-change.wav":"6832795921a58f8f551ec7de3344d0a7d88f6bd3f7334aa858e806ed65765c36","bill-gu-both-confirm.wav":"740203c8dfdfbc32ef9e5c013808c8410493a112e133817147fd56b029bf0331","bill-gu-one-ask.wav":"c5e61d9e116dd5fb04294972e9844e2c7b6318b90ae3a453ffa6bf218829642d","bill-gu-one-change.wav":"2c23932740dfcf7d47fa0261fd44df4c144ccbfd256783c0ee3635fd37d3d678","bill-gu-one-confirm.wav":"0c1580bdfd34c95eeafb0ab5188b7ca2c2270a2134021ac3c4c515c6a4b2e7fc","bill-gu-one-total.wav":"6f9c6c022a28dd7af4b95ef19c7b2ffe36421f12c30cefb38514436a4f0bf13d","bill-gu-split-ask.wav":"7357c849b937681f00edd401d18a44a3f0a0795ee77db2b03c3d5cdc104e4b87","bill-gu-split-change.wav":"b1e87c9f76c0d727b3fcb3af42c82465f50bfa506f89ca9dc3ba7afed5ba44d3","bill-gu-split-confirm.wav":"675a8d384c2224c2b1b4d10fd76a31a262996a70a0be4efd76a850e52fe43fdd","bill-gu-check-bill.wav":"8dad17438b792b7fb6b4caa6906f905dac14b4428684f128c29f56cb4fb0f42b","bill-pa-both-ask.wav":"fc99db556616bea4ba43b2806efef38bac52dc3bbdcccc630615275877278c1e","bill-pa-both-change.wav":"5405ffa43ea781fb7a38cfcb8ed55d1d49cf7c68318a8e179bdd899186d80b1e","bill-pa-both-confirm.wav":"7856fd236ae9f02a9becbe135b5933abe0341214577b84991fca629d40a35d16","bill-pa-one-ask.wav":"46b9fb3aa4ee73ebd13bfb82e39c37120d2831d8ef847a00de1516186fe8e5f7","bill-pa-one-change.wav":"aa893cab1fc81bbbad3a861dd88278555fec1b995e04bdc4dda9b35e04d8fe7a","bill-pa-one-confirm.wav":"717bcad0c6644f43571b2efb8003975c2180de82706ba04b9c4338a645fade88","bill-pa-one-total.wav":"2a2e62fc6d40912af05bfdf90d6a418e7494da690c022914634b58ca6268c4ca","bill-pa-split-ask.wav":"a78b8f796ad1c045e998aaf64704c9ba2c3a40c39a64f6f9f764ff4f1cefc44a","bill-pa-split-change.wav":"fa7079210d912882543dd46d1b4fe1240634005bc495fa41792de92a89396959","bill-pa-split-confirm.wav":"8ba71bdd44d892789bf71b92dd4c1b330e1aabd43387d1f4a0dc5c361d40b764","bill-pa-check-bill.wav":"681d7f6100aa7508db4eda8616612bd7242802064dcd927f24c213aa2982a814","bill-od-both-ask.wav":"683b0203e0db8bd86a928889e98b6881750b73746264ba73b2c31417ec370cc7","bill-od-both-change.wav":"1156e14b2e81621ed7bae57d2023dc634d8134e55270a12705ffdc69027b8655","bill-od-both-confirm.wav":"7ad4a1d0880bd944f3cb6260949678bbf0178290545322e4f088fb3a2d197678","bill-od-one-ask.wav":"b7f04e0a7acceb39d24dbca9bb329054cacd4a768e759294ddb55b865e8d2afa","bill-od-one-change.wav":"a64dd9a4f7d12599b55c67f9496ddcb9687a8ce54b3e8b5cee962b335693067b","bill-od-one-confirm.wav":"99f856cd1018ab6e41dc803bdc5084496c5f2c0bbb560daa2884defaf965c720","bill-od-one-total.wav":"61d87bd05c002f90e3e9132e5a3261b7e44eb8d525d729584118c7c2d2a45f6e","bill-od-split-ask.wav":"7e6786bedb9938aa942f8e6beb228487594f5b3a47bce7bfd80b2e5396bb5f22","bill-od-split-change.wav":"b1b708c09024126b566a3a72ba7352a8898b3f4eb83780ec324be25610de4bcf","bill-od-split-confirm.wav":"8b72af97907b42ddd3e57cd717d986ec73ae60117347f8eab3ccf83c95002952","bill-od-check-bill.wav":"f77592801c3bf69c6b76e649c2a2fba4cd04f47cce8dbc10b677bdf3980556fc" }
const recordings = new Set(Object.keys(practiceHashes)
  .map(name => new URL('./practice/' + name, root).href))
// Mohan's bills in the other nine languages are saved one language at a time.
const billFile = /\/bill-([a-z]{2})-[a-z-]+\.wav$/
const practiceFiles = new Set([...recordings].filter(url => !billFile.test(url)))

async function matchesRecording(url, response) {
  const expected = practiceHashes[url.split('/').pop()]
  if (!expected || !response || response.status !== 200) return false
  const bytes = await response.clone().arrayBuffer()
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('') === expected
}

async function copyRecordings(previous, current) {
  const old = await caches.open(previous)
  for (const url of recordings) {
    if (await current.match(url, { ignoreVary: true })) continue
    const saved = await old.match(url, { ignoreVary: true })
    if (await matchesRecording(url, saved)) await current.put(url, saved)
  }
}

// An open tab can still request a previous lazy module after clients.claim().
// Keep one generation of deferred scripts and CSS. The private suffix prevents
// copying them on the next upgrade or matching a current bundle by mistake.
function deferredAsset(url) {
  return url.href.startsWith(root.href) && !url.search && !appShell.has(url.href) &&
    /^assets\/(?!index-)[\w-]+\.(?:js|css)$/.test(url.pathname.slice(root.pathname.length))
}

async function copyDeferredAssets(previous, current) {
  const old = await caches.open(previous)
  for (const req of await old.keys()) {
    if (!deferredAsset(new URL(req.url))) continue
    const response = await old.match(req, { ignoreVary: true })
    if (response?.ok) await current.put(req.url + '?previous', response)
  }
}

let activating
const worksheetFiles = ['change', 'total', 'split-change', 'split-confirm', 'both-change', 'both-confirm', 'check-bill']
  .map(key => new URL('./practice/chai-' + key + '.wav', root).href)
const orderFiles = [...practiceFiles].filter(url => !/chai-(?:source-hi|dub-ta)\.wav$/.test(url))
const pending = new Map()

function cacheVoice(cache, url) {
  // A learner can open the worksheet while the exercise is still saving.
  // Share the overlapping requests while letting either page add missing files.
  if (!pending.has(url)) {
    const promise = (async () => {
      if (await matchesRecording(url, await cache.match(url, { ignoreVary: true }))) return
      const response = await fetch(new Request(url, { cache: 'reload' }))
      if (await matchesRecording(url, response)) await cache.put(url, response)
    })().finally(() => pending.delete(url))
    pending.set(url, promise)
  }
  return pending.get(url)
}

async function savePractice(paths, requested = false) {
  // Chromium may send a message before the activate event even starts.
  // Wait for the new controller to finish copying the saved recordings.
  const controller = self.registration?.active
  if (controller?.state === 'activating') {
    await new Promise(resolve => controller.addEventListener('statechange', resolve, { once: true }))
    if (controller.state !== 'activated') return
  }
  await activating
  const cache = await caches.open(SHELL_CACHE)
  if (requested || !self.navigator?.connection?.saveData) {
    await Promise.allSettled(Array.from(paths, url => cacheVoice(cache, url)))
  }
  return cache
}

self.addEventListener('message', event => {
  const requested = event.data === 'save-orders'
  const bill = /^save-bill-([a-z]{2})$/.exec(event.data)?.[1]
  if (!requested && !bill && event.data !== 'save-practice' && event.data !== 'save-worksheet') return
  // The worksheet normally needs seven clips. Its explicit download adds
  // the four missing turns from the linked exercises and leaves out dubbing.
  const files = bill ? [...recordings].filter(url => billFile.exec(url)?.[1] === bill) : requested ? orderFiles : event.data === 'save-worksheet' ? worksheetFiles : practiceFiles
  const reply = event.ports?.[0]
  event.waitUntil(savePractice(files, requested).then(async cache => {
    if (!reply) return
    const present = await Promise.all(orderFiles.map(async url =>
      matchesRecording(url, await cache.match(url, { ignoreVary: true }))))
    reply.postMessage({ saved: present.filter(Boolean).length, total: orderFiles.length })
  }).catch(() => reply?.postMessage(null)))
})

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE)
    const requests = [...appShell].map(url => new Request(url, {
      cache: url.includes('/assets/') ? 'force-cache' : 'reload'
    }))
    await cache.addAll(requests)
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  activating = (async () => {
    const keys = await caches.keys()
    const previous = keys.filter(key => key.startsWith(SHELL_PREFIX) && key !== SHELL_CACHE)
    const current = await caches.open(SHELL_CACHE)
    for (const key of previous) {
      // Optional recordings must never block a working app update.
      try { await copyRecordings(key, current) } catch { /* Retry when the exercise opens. */ }
      try { await copyDeferredAssets(key, current) } catch { /* A full cache must not block activation. */ }
      await caches.delete(key)
    }
    await self.clients.claim()
  })()
  event.waitUntil(activating)
})

async function serveShell(req, url) {
  const cache = await caches.open(SHELL_CACHE)
  if (req.mode === 'navigate') {
    try {
      const res = await fetch(req)
      if (res.ok || res.status < 500) return res
    } catch { /* The installed release is available below. */ }
    const worksheet = url.pathname === root.pathname + 'mohan/' || url.pathname === root.pathname + 'mohan/index.html'
    return (await cache.match(worksheet ? './mohan/index.html' : './index.html', { ignoreVary: true })) || Response.error()
  }
  // A tap can arrive while this same recording is still downloading.
  // If saving fails, the normal playback request gets another chance.
  const saving = pending.get(url.href)
  if (saving) await saving.catch(() => {})
  const cached = await cache.match(url.href, { ignoreVary: true })
  if (cached) return cached
  const res = await fetch(req)
  if (res.ok && res.type === 'basic') {
    try {
      if (!recordings.has(url.href) || await matchesRecording(url.href, res)) {
        await cache.put(url.href, res.clone())
      }
    } catch { /* A full cache must not block playback. */ }
  }
  return res
}

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return
  const path = url.pathname.slice(root.pathname.length)
  if (path.startsWith('api/') || path.endsWith('.webm') || path.endsWith('.mp4')) return

  if (path.startsWith('voices/') && path.endsWith('.wav')) {
    event.respondWith(caches.open(POCKET_CACHE).then(async cache =>
      (await cache.match(req, { ignoreSearch: true })) || fetch(req)
    ))
    return
  }

  if (req.mode !== 'navigate' && deferredAsset(url)) {
    event.respondWith(caches.open(SHELL_CACHE).then(async cache =>
      (await cache.match(url.href + '?previous', { ignoreVary: true })) || fetch(req)
    ))
    return
  }

  // The sharper picture is never stored. Use the saved one offline.
  if (/^scenes\/[a-z]+\/poster-(?:mobile|desktop)-2x\.avif$/.test(path)) {
    event.respondWith(fetch(req).catch(async () =>
      (await caches.match(url.href.replace('-2x.', '.'), { ignoreVary: true })) || Response.error()))
    return
  }

  if (req.mode === 'navigate') {
    if (path === 'mohan') {
      const target = new URL('./mohan/', root)
      target.search = url.search
      event.respondWith(Response.redirect(target.href, 308))
      return
    }
    if (path && !['index.html', 'mohan/', 'mohan/index.html'].includes(path)) return
  } else if (!appShell.has(url.href) && !recordings.has(url.href) && !/^scenes\/[a-z]+\/(?:poster-(?:mobile|desktop)\.(?:avif|webp|jpg)|plate-(?:mobile|desktop)\.avif)$/.test(path)) {
    return
  }
  event.respondWith(serveShell(req, url))
})

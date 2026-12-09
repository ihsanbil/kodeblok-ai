/* Pustaka aset KodeBlok: sprite (SVG), latar (canvas), suara (sintesis) */
window.KB = window.KB || {};
(function (KB) {
'use strict';
/* Polyfill roundRect untuk browser lama (Safari < 16, Chrome < 99) yang masih banyak di perangkat sekolah */
if (window.CanvasRenderingContext2D && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    r = Math.max(0, Math.min(typeof r === 'number' ? r : 0, w / 2, h / 2));
    this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); return this;
  };
}
const G = '<g stroke="#1B2540" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">';
const eye = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r || 4}" fill="#1B2540" stroke="none"/>`;
const eyes = (y, dx, r) => eye(50 - dx, y, r) + eye(50 + dx, y, r);
const smile = (y, w) => `<path d="M${50 - w} ${y}q${w} ${w * .9} ${w * 2} 0" fill="none"/>`;
const S = [];
const add = (genre, id, name, body) => S.push({ id, name, genre, svg: G + body + '</g>' });

/* ---------- HEWAN ---------- */
add('Hewan', 'mimi', 'Mimi', '<path d="M19 42L23 12 45 29z" fill="#1FA58E"/><path d="M81 42L77 12 55 29z" fill="#1FA58E"/><ellipse cx="50" cy="58" rx="35" ry="30" fill="#1FA58E"/>' + eyes(53, 13, 4.5) + '<path d="M44 66q6 5 12 0M50 60v5" fill="none"/><path d="M14 58h15M15 68l14-4M86 58H71M85 68l-14-4" fill="none" stroke-width="2.5"/>');
add('Hewan', 'doggo', 'Doggo', '<ellipse cx="20" cy="44" rx="11" ry="22" fill="#8A5A34" transform="rotate(12 20 44)"/><ellipse cx="80" cy="44" rx="11" ry="22" fill="#8A5A34" transform="rotate(-12 80 44)"/><ellipse cx="50" cy="52" rx="32" ry="31" fill="#D9A066"/><ellipse cx="50" cy="66" rx="17" ry="13" fill="#F6E3C8"/><ellipse cx="50" cy="60" rx="7" ry="5" fill="#1B2540"/>' + eyes(44, 14, 4) + '<path d="M50 65v6M42 73q8 5 16 0" fill="none"/>');
add('Hewan', 'kero', 'Kero', '<circle cx="29" cy="31" r="14" fill="#7BC74D"/><circle cx="71" cy="31" r="14" fill="#7BC74D"/><ellipse cx="50" cy="62" rx="38" ry="28" fill="#7BC74D"/><circle cx="29" cy="31" r="5" fill="#1B2540" stroke="none"/><circle cx="71" cy="31" r="5" fill="#1B2540" stroke="none"/><path d="M28 64q22 18 44 0" fill="none"/>');
add('Hewan', 'bebek', 'Bebek', '<path d="M50 20q-5-12 5-14" fill="none"/><circle cx="50" cy="54" r="35" fill="#FFD84D"/><ellipse cx="50" cy="66" rx="16" ry="9" fill="#FF9F1C"/>' + eyes(46, 15, 4.5));
add('Hewan', 'ikan', 'Ikan', '<path d="M78 50L96 30V70z" fill="#4C97FF"/><ellipse cx="46" cy="50" rx="35" ry="25" fill="#5BA8FF"/><circle cx="29" cy="44" r="6" fill="#fff"/>' + eye(28, 44, 3) + '<path d="M46 32q9 18 0 36M30 58q5 4 10 0" fill="none" stroke-width="2.5"/>');
add('Hewan', 'kelinci', 'Kelinci', '<ellipse cx="34" cy="24" rx="9" ry="22" fill="#F3EFE6"/><ellipse cx="66" cy="24" rx="9" ry="22" fill="#F3EFE6"/><ellipse cx="34" cy="26" rx="3.5" ry="14" fill="#FFB3C8" stroke="none"/><ellipse cx="66" cy="26" rx="3.5" ry="14" fill="#FFB3C8" stroke="none"/><ellipse cx="50" cy="64" rx="31" ry="27" fill="#F3EFE6"/>' + eyes(58, 14, 4) + '<circle cx="50" cy="66" r="3.8" fill="#FF7FA5"/>' + smile(70, 6));
add('Hewan', 'panda', 'Panda', '<circle cx="24" cy="26" r="12" fill="#1B2540"/><circle cx="76" cy="26" r="12" fill="#1B2540"/><circle cx="50" cy="54" r="35" fill="#fff"/><ellipse cx="35" cy="50" rx="9" ry="12" fill="#1B2540" transform="rotate(20 35 50)"/><ellipse cx="65" cy="50" rx="9" ry="12" fill="#1B2540" transform="rotate(-20 65 50)"/><circle cx="36" cy="50" r="3" fill="#fff" stroke="none"/><circle cx="64" cy="50" r="3" fill="#fff" stroke="none"/><ellipse cx="50" cy="65" rx="6" ry="4.5" fill="#1B2540"/>' + smile(71, 6));
add('Hewan', 'ayam', 'Pitik', '<path d="M38 22q3-14 12-5 6-12 12 5z" fill="#E5484D"/><circle cx="50" cy="55" r="34" fill="#fff"/>' + eyes(48, 14, 4) + '<path d="M43 58l7 11 7-11z" fill="#FF9F1C"/><path d="M50 82q-3 8 0 10" fill="none"/>');

/* ---------- KARAKTER ---------- */
add('Karakter', 'blip', 'Blip', '<line x1="50" y1="10" x2="50" y2="24" fill="none"/><circle cx="50" cy="10" r="5" fill="#FFC857"/><rect x="16" y="24" width="68" height="58" rx="22" fill="#FF6B3D"/><rect x="26" y="37" width="48" height="26" rx="12" fill="#1B2540"/><circle cx="40" cy="50" r="5" fill="#5BE3FF" stroke="none"/><circle cx="60" cy="50" r="5" fill="#5BE3FF" stroke="none"/><path d="M42 72q8 6 16 0" fill="none"/><rect x="7" y="46" width="9" height="18" rx="4.5" fill="#FFC857"/><rect x="84" y="46" width="9" height="18" rx="4.5" fill="#FFC857"/>');
add('Karakter', 'astronot', 'Astronot', '<rect x="26" y="62" width="48" height="32" rx="14" fill="#F3EFE6"/><circle cx="50" cy="40" r="30" fill="#F3EFE6"/><rect x="28" y="27" width="44" height="26" rx="13" fill="#1B2540"/><ellipse cx="39" cy="36" rx="6" ry="3" fill="#5BE3FF" stroke="none" opacity=".85"/><rect x="42" y="68" width="16" height="10" rx="3" fill="#FF6B3D"/>');
add('Karakter', 'ninja', 'Ninja', '<circle cx="50" cy="52" r="34" fill="#243055"/><rect x="18" y="40" width="64" height="22" rx="11" fill="#F3D9B5"/>' + eyes(51, 13, 3.5) + '<path d="M16 34H84" stroke="#E5484D" stroke-width="7" fill="none"/><path d="M84 34l10 9-11 1z" fill="#E5484D"/>');
add('Karakter', 'penyihir', 'Penyihir', '<path d="M50 4L74 52H26z" fill="#7A52E0"/><ellipse cx="50" cy="54" rx="38" ry="9" fill="#5B3BB8"/><rect x="36" y="42" width="28" height="7" fill="#FFC857" stroke-width="2.5"/><circle cx="50" cy="73" r="19" fill="#F3D9B5"/>' + eyes(71, 8, 3) + smile(79, 5));
add('Karakter', 'raja', 'Raja', '<path d="M24 36l11 14 15-24 15 24 11-14v28H24z" fill="#FFC857"/><circle cx="50" cy="72" r="21" fill="#F3D9B5"/>' + eyes(70, 8, 3) + smile(78, 6) + '<circle cx="50" cy="52" r="4" fill="#E5484D" stroke-width="2"/>');

/* ---------- FANTASI ---------- */
add('Fantasi', 'naga', 'Naga', '<path d="M26 36L18 8 42 26zM74 36L82 8 58 26z" fill="#FFC857"/><ellipse cx="50" cy="58" rx="35" ry="29" fill="#4CCB6A"/><ellipse cx="50" cy="71" rx="19" ry="12" fill="#B8F0C4"/><circle cx="43" cy="71" r="2.5" fill="#1B2540" stroke="none"/><circle cx="57" cy="71" r="2.5" fill="#1B2540" stroke="none"/>' + eyes(50, 15, 4.5) + '<path d="M36 30l4-10 6 10M54 30l6-10 4 10" fill="#FF6B3D" stroke-width="2.5"/>');
add('Fantasi', 'hantu', 'Hantu', '<path d="M20 90V46C20 22 34 10 50 10s30 12 30 36v44l-10-8-10 8-10-8-10 8-10-8z" fill="#fff"/>' + eyes(44, 12, 5) + '<ellipse cx="50" cy="62" rx="7" ry="9" fill="#1B2540"/>');
add('Fantasi', 'unikorn', 'Unikorn', '<path d="M50 2L58 32H42z" fill="#FFC857"/><circle cx="24" cy="48" r="13" fill="#FF8FB1"/><circle cx="20" cy="66" r="11" fill="#9966FF"/><circle cx="26" cy="80" r="9" fill="#4C97FF"/><ellipse cx="54" cy="58" rx="28" ry="30" fill="#fff"/><ellipse cx="46" cy="38" rx="9" ry="12" fill="#fff" transform="rotate(-30 46 38)"/>' + eye(56, 50, 4) + '<ellipse cx="58" cy="74" rx="10" ry="7" fill="#FFD0DE"/>');
add('Fantasi', 'monster', 'Monster', '<path d="M24 30L18 8 38 22zM76 30L82 8 62 22z" fill="#FFC857"/><circle cx="50" cy="55" r="36" fill="#8A6BFF"/><circle cx="50" cy="46" r="15" fill="#fff"/><circle cx="50" cy="46" r="7" fill="#1B2540" stroke="none"/><path d="M30 72h40l-5 10-5-8-5 8-5-8-5 8-5-8z" fill="#fff" stroke-width="2.5"/>');
add('Fantasi', 'alien', 'Alien', '<path d="M38 16L30 4M62 16L70 4" fill="none"/><circle cx="30" cy="4" r="3.5" fill="#FFC857"/><circle cx="70" cy="4" r="3.5" fill="#FFC857"/><ellipse cx="50" cy="52" rx="34" ry="38" fill="#9BE564"/><ellipse cx="35" cy="48" rx="10" ry="14" fill="#1B2540" transform="rotate(-20 35 48)"/><ellipse cx="65" cy="48" rx="10" ry="14" fill="#1B2540" transform="rotate(20 65 48)"/>' + smile(74, 6));

/* ---------- MAKANAN ---------- */
add('Makanan', 'apel', 'Apel', '<path d="M50 28q-6-14 6-20" fill="none"/><path d="M52 22q18-10 26 2-14 6-26-2z" fill="#4CCB6A"/><path d="M50 30C30 20 8 34 12 60c4 22 22 34 38 28 16 6 34-6 38-28 4-26-18-40-38-30z" fill="#E5484D"/><path d="M28 48q-2 10 4 18" fill="none" stroke="#fff" stroke-width="3" opacity=".6"/>');
add('Makanan', 'pisang', 'Pisang', '<path d="M20 22q6 62 62 56-8 14-34 14Q6 90 14 28z" fill="#FFD84D"/><path d="M16 22l8-12 4 14z" fill="#8A5A34" stroke-width="2.5"/>');
add('Makanan', 'pizza', 'Pizza', '<path d="M50 94L10 26Q50 6 90 26z" fill="#FFC857"/><path d="M10 26Q50 6 90 26" fill="none" stroke="#D98A3D" stroke-width="8"/><circle cx="40" cy="38" r="6" fill="#E5484D" stroke-width="2.5"/><circle cx="62" cy="40" r="6" fill="#E5484D" stroke-width="2.5"/><circle cx="50" cy="60" r="6" fill="#E5484D" stroke-width="2.5"/>');
add('Makanan', 'eskrim', 'Es Krim', '<path d="M30 54H70L50 94z" fill="#E6A965"/><circle cx="50" cy="40" r="22" fill="#FF8FB1"/><circle cx="50" cy="22" r="14" fill="#FFF0D0"/><circle cx="50" cy="8" r="4" fill="#E5484D" stroke-width="2.5"/>');
add('Makanan', 'burger', 'Burger', '<path d="M12 46Q12 12 50 12t38 34z" fill="#E6A965"/><path d="M10 54q10 8 20 0t20 0 20 0 20 0" fill="none" stroke="#4CCB6A" stroke-width="8"/><rect x="12" y="60" width="76" height="12" rx="6" fill="#8A5A34"/><path d="M12 78h76q0 14-38 14T12 78z" fill="#E6A965"/>');
add('Makanan', 'donat', 'Donat', '<path fill-rule="evenodd" d="M50 12a38 38 0 1 0 .01 0zM50 40a10 10 0 1 1-.01 0z" fill="#FF8FB1"/><path d="M30 30l6 4M64 24l-3 6M72 52l7 1M30 68l5-4M56 78l1-7" fill="none" stroke="#FFC857" stroke-width="4"/>');

/* ---------- TRANSPORTASI ---------- */
add('Transportasi', 'roket', 'Roket', '<path d="M50 6C73 22 75 52 67 76H33C25 52 27 22 50 6z" fill="#F3EFE6"/><circle cx="50" cy="40" r="9" fill="#5BE3FF"/><path d="M34 58L16 80l20-5zM66 58l18 22-20-5z" fill="#FF6B3D"/><path d="M42 76l8 19 8-19z" fill="#FFC857"/>');
add('Transportasi', 'mobil', 'Mobil', '<path d="M6 66q0-14 14-16l10-18h38l12 18q16 2 16 16v10H6z" fill="#E5484D"/><path d="M34 36h16v14H27zM56 36h12l9 14H56z" fill="#BDEBFF" stroke-width="2.5"/><circle cx="28" cy="78" r="11" fill="#1B2540"/><circle cx="72" cy="78" r="11" fill="#1B2540"/><circle cx="28" cy="78" r="4" fill="#F3EFE6" stroke="none"/><circle cx="72" cy="78" r="4" fill="#F3EFE6" stroke="none"/>');
add('Transportasi', 'pesawat', 'Pesawat', '<path d="M8 56q0-12 14-14l52-6q22 0 22 12t-22 12l-52 4q-14-2-14-8z" fill="#F3EFE6"/><path d="M44 42L32 12h13l20 30zM44 62L32 90h13l20-28z" fill="#4C97FF"/><circle cx="78" cy="48" r="4.5" fill="#5BE3FF"/><circle cx="64" cy="49" r="3" fill="#5BE3FF" stroke="none"/>');
add('Transportasi', 'kapal', 'Kapal', '<path d="M8 66h84l-14 22H22z" fill="#8A5A34"/><path d="M50 12v54" fill="none"/><path d="M54 14l30 44H54z" fill="#fff"/><path d="M46 24L20 58h26z" fill="#FF6B3D"/>');
add('Transportasi', 'sepeda', 'Sepeda', '<circle cx="24" cy="66" r="18" fill="none"/><circle cx="76" cy="66" r="18" fill="none"/><path d="M24 66L40 36h28L76 66M40 36l12 30h24M36 28h14M64 28l6 8" fill="none" stroke="#FF6B3D"/><circle cx="52" cy="66" r="4" fill="#FFC857"/>');

/* ---------- ALAM ---------- */
add('Alam', 'bintang', 'Bintang', '<polygon points="50,7 62,36 93,38 69,58 77,89 50,72 23,89 31,58 7,38 38,36" fill="#FFC857"/>' + eyes(50, 9, 3.8) + smile(61, 8));
add('Alam', 'awan', 'Awan', '<path d="M26 76a18 18 0 0 1 2-36 22 22 0 0 1 42-6 20 20 0 0 1 4 42z" fill="#fff"/>' + eyes(58, 12, 3.5) + smile(66, 5));
add('Alam', 'pohon', 'Pohon', '<rect x="42" y="56" width="16" height="36" rx="4" fill="#8A5A34"/><circle cx="50" cy="34" r="26" fill="#4CCB6A"/><circle cx="30" cy="52" r="16" fill="#4CCB6A"/><circle cx="70" cy="52" r="16" fill="#4CCB6A"/><circle cx="42" cy="30" r="4" fill="#E5484D" stroke-width="2"/><circle cx="62" cy="44" r="4" fill="#E5484D" stroke-width="2"/>');
add('Alam', 'bunga', 'Bunga', '<path d="M50 52v42" fill="none" stroke="#4CCB6A" stroke-width="5"/><path d="M50 78q16-16 28-6-8 14-28 6z" fill="#4CCB6A" stroke-width="2.5"/><circle cx="50" cy="20" r="12" fill="#FF8FB1"/><circle cx="72" cy="36" r="12" fill="#FF8FB1"/><circle cx="28" cy="36" r="12" fill="#FF8FB1"/><circle cx="36" cy="56" r="12" fill="#FF8FB1"/><circle cx="64" cy="56" r="12" fill="#FF8FB1"/><circle cx="50" cy="40" r="12" fill="#FFC857"/>');
add('Alam', 'matahari', 'Matahari', '<path d="M50 6v14M50 80v14M6 50h14M80 50h14M19 19l10 10M71 71l10 10M81 19L71 29M29 71L19 81" fill="none" stroke="#FFAA00" stroke-width="5"/><circle cx="50" cy="50" r="26" fill="#FFD84D"/>' + eyes(46, 9, 3.5) + smile(57, 8));
add('Alam', 'bulan', 'Bulan', '<path d="M64 8a42 42 0 1 0 28 68A36 36 0 0 1 64 8z" fill="#FFE9A8"/><circle cx="36" cy="56" r="4" fill="#E8CF85" stroke-width="2"/><circle cx="48" cy="76" r="3" fill="#E8CF85" stroke-width="2"/>');
add('Alam', 'hati', 'Hati', '<path d="M50 90C8 60 6 28 27 20c12-4 21 2 23 11 2-9 11-15 23-11 21 8 19 40-23 70z" fill="#FF4F79"/><path d="M30 34q-6 6-4 14" fill="none" stroke="#fff" stroke-width="3" opacity=".7"/>');

/* ---------- BENDA ---------- */
add('Benda', 'kado', 'Kado', '<rect x="14" y="40" width="72" height="50" rx="5" fill="#4C97FF"/><rect x="10" y="30" width="80" height="16" rx="5" fill="#6FB1FF"/><path d="M50 30v60" stroke="#FFC857" stroke-width="10" fill="none"/><path d="M50 30Q34 6 28 20t22 10Q66 6 72 20T50 30z" fill="#FFC857" stroke-width="3"/>');
add('Benda', 'kunci', 'Kunci', '<circle cx="30" cy="34" r="22" fill="#FFC857"/><circle cx="30" cy="34" r="8" fill="#fff"/><path d="M46 48L88 90M74 76l8-8M64 66l8-8" fill="none" stroke="#FFC857" stroke-width="10"/><path d="M46 48L88 90" fill="none" stroke-width="3"/>');
add('Benda', 'lampu', 'Lampu', '<path d="M50 6C28 6 16 22 20 42c2 12 12 18 14 28h32c2-10 12-16 14-28C84 22 72 6 50 6z" fill="#FFE98A"/><rect x="34" y="70" width="32" height="8" rx="3" fill="#AEB6C8"/><rect x="38" y="80" width="24" height="8" rx="3" fill="#AEB6C8"/><path d="M42 50l8-12 8 12" fill="none" stroke="#FF9F1C" stroke-width="3"/>');
add('Benda', 'buku', 'Buku', '<path d="M12 18h34q4 0 4 6v66H16q-4 0-4-6z" fill="#E5484D"/><path d="M88 18H54q-4 0-4 6v66h34q4 0 4-6z" fill="#FF8FB1"/><path d="M22 36h18M22 48h18M60 36h18M60 48h18" fill="none" stroke="#fff" stroke-width="3"/>');
add('Benda', 'koin', 'Koin', '<circle cx="50" cy="50" r="38" fill="#FFC857"/><circle cx="50" cy="50" r="26" fill="#FFE08A" stroke-width="2.5"/><path d="M50 34v32M42 42q8-6 16 0M42 58q8 6 16 0" fill="none" stroke-width="3"/>');

/* ---------- OLAHRAGA ---------- */
add('Olahraga', 'bolabola', 'Bola Sepak', '<circle cx="50" cy="50" r="38" fill="#fff"/><path d="M50 30l17 12-6 20H39l-6-20z" fill="#1B2540"/><path d="M50 30V12M67 42l18-6M61 62l12 16M39 62L27 78M33 42l-18-6" fill="none" stroke-width="3"/>');
add('Olahraga', 'basket', 'Bola Basket', '<circle cx="50" cy="50" r="38" fill="#FF8A3D"/><path d="M12 50h76M50 12v76M22 22q20 28 0 56M78 22q-20 28 0 56" fill="none" stroke-width="3"/>');
add('Olahraga', 'trofi', 'Trofi', '<path d="M28 12h44v26q0 24-22 28-22-4-22-28z" fill="#FFC857"/><path d="M28 20H12q0 22 18 26M72 20h16q0 22-18 26" fill="none"/><rect x="44" y="66" width="12" height="14" fill="#FFC857"/><rect x="30" y="80" width="40" height="12" rx="4" fill="#E5A100"/>');


/* ---------- HEWAN (tambahan) ---------- */
add('Hewan', 'penguin', 'Penguin', '<ellipse cx="50" cy="56" rx="34" ry="38" fill="#243055"/><ellipse cx="50" cy="62" rx="22" ry="28" fill="#fff"/>' + eyes(36, 12, 4) + '<path d="M42 44l8 10 8-10z" fill="#FF9F1C"/><path d="M16 60q-8 12 0 22M84 60q8 12 0 22" fill="#243055"/><path d="M36 92h10M54 92h10" stroke="#FF9F1C" stroke-width="6" fill="none"/>');
add('Hewan', 'singa', 'Singa', '<circle cx="50" cy="52" r="42" fill="#E8903A"/><circle cx="50" cy="54" r="29" fill="#FFD08A"/><circle cx="28" cy="30" r="8" fill="#FFD08A"/><circle cx="72" cy="30" r="8" fill="#FFD08A"/>' + eyes(48, 12, 4) + '<ellipse cx="50" cy="60" rx="6" ry="4.5" fill="#1B2540"/><path d="M50 65v5M42 72q8 5 16 0" fill="none"/>');
add('Hewan', 'kupu', 'Kupu-kupu', '<path d="M50 50C30 10 6 20 12 46c4 14 24 10 38 4z" fill="#FF8FB1"/><path d="M50 50C70 10 94 20 88 46c-4 14-24 10-38 4z" fill="#FF8FB1"/><path d="M50 52C34 60 18 70 26 84c8 8 20-4 24-24z" fill="#FFC857"/><path d="M50 52C66 60 82 70 74 84c-8 8-20-4-24-24z" fill="#FFC857"/><rect x="45" y="30" width="10" height="50" rx="5" fill="#1B2540"/><path d="M47 30q-6-14-12-14M53 30q6-14 12-14" fill="none" stroke-width="2.5"/>');
add('Hewan', 'kura', 'Kura-kura', '<ellipse cx="50" cy="56" rx="38" ry="28" fill="#4CCB6A"/><path d="M28 50h44M40 34l-4 16 8 12M60 34l4 16-8 12" fill="none" stroke-width="2.5"/><circle cx="86" cy="48" r="11" fill="#7BDB8E"/>' + eye(89, 45, 2.5) + '<ellipse cx="26" cy="86" rx="9" ry="6" fill="#7BDB8E"/><ellipse cx="68" cy="86" rx="9" ry="6" fill="#7BDB8E"/>');
/* ---------- FANTASI (tambahan) ---------- */
add('Fantasi', 'peri', 'Peri', '<path d="M50 52C26 24 8 34 14 52c4 12 24 8 36 2zM50 52C74 24 92 34 86 52c-4 12-24 8-36 2z" fill="#BDEBFF"/><circle cx="50" cy="34" r="16" fill="#F3D9B5"/><path d="M34 30q4-18 16-14 12-4 16 14-16-8-32 0z" fill="#FF8FB1"/>' + eyes(36, 6, 2.6) + '<path d="M38 52h24l6 36H32z" fill="#FF8FB1"/><path d="M44 8l3 6 6 1-5 4 1 6-5-3-5 3 1-6-5-4 6-1z" fill="#FFC857" stroke-width="2"/>');
add('Fantasi', 'robotjahat', 'Robot Jahat', '<path d="M24 24L14 8M76 24L86 8" fill="none"/><rect x="14" y="22" width="72" height="62" rx="12" fill="#6E7A99"/><rect x="24" y="36" width="52" height="22" rx="6" fill="#1B2540"/><path d="M30 42l16 6-16 4zM70 42L54 48l16 4z" fill="#FF5C61" stroke="none"/><path d="M30 70h40M38 66v10M50 66v10M62 66v10" fill="none" stroke-width="3"/>');
/* ---------- MAKANAN (tambahan) ---------- */
add('Makanan', 'cupcake', 'Cupcake', '<path d="M24 56h52l-8 36H32z" fill="#E6A965"/><path d="M30 56q-14-4-8-18 6-14 20-10 4-16 22-10 12 6 10 20 14 4 6 16z" fill="#FF8FB1"/><circle cx="50" cy="14" r="6" fill="#E5484D" stroke-width="2.5"/><path d="M36 62l4 26M50 62v28M64 62l-4 26" fill="none" stroke-width="2" opacity=".5"/>');
add('Makanan', 'semangka', 'Semangka', '<path d="M8 36a42 42 0 0 0 84 0z" fill="#4CCB6A"/><path d="M14 36a36 36 0 0 0 72 0z" fill="#FF5C7A"/><circle cx="34" cy="48" r="2.6" fill="#1B2540" stroke="none"/><circle cx="50" cy="58" r="2.6" fill="#1B2540" stroke="none"/><circle cx="66" cy="48" r="2.6" fill="#1B2540" stroke="none"/>');
/* ---------- LUAR ANGKASA ---------- */
add('Luar angkasa', 'planet', 'Planet', '<circle cx="50" cy="50" r="28" fill="#FF8A3D"/><path d="M30 44q20-8 40 0M28 58q22 8 44 0" fill="none" stroke="#FFD08A" stroke-width="4"/><ellipse cx="50" cy="52" rx="46" ry="12" fill="none" stroke="#FFC857" stroke-width="5" transform="rotate(-18 50 52)"/>');
add('Luar angkasa', 'ufo', 'UFO', '<path d="M30 46q0-26 20-26t20 26z" fill="#BDEBFF"/><ellipse cx="50" cy="52" rx="44" ry="16" fill="#AEB6C8"/><circle cx="26" cy="54" r="4" fill="#FFC857" stroke-width="2"/><circle cx="50" cy="58" r="4" fill="#FFC857" stroke-width="2"/><circle cx="74" cy="54" r="4" fill="#FFC857" stroke-width="2"/><path d="M36 66l-8 22M64 66l8 22" fill="none" stroke-width="3"/>');
add('Luar angkasa', 'satelit', 'Satelit', '<rect x="38" y="38" width="24" height="24" rx="5" fill="#F3EFE6"/><rect x="2" y="42" width="30" height="16" fill="#4C97FF"/><rect x="68" y="42" width="30" height="16" fill="#4C97FF"/><path d="M32 50h6M62 50h6M50 38V24" fill="none"/><circle cx="50" cy="20" r="5" fill="#FF6B3D"/>');
add('Luar angkasa', 'komet', 'Komet', '<path d="M64 36L6 12l24 36-18 28z" fill="#FFB347" opacity=".85"/><circle cx="68" cy="52" r="24" fill="#B8BCC8"/><circle cx="60" cy="46" r="5" fill="#9AA0B0" stroke-width="2"/><circle cx="76" cy="60" r="4" fill="#9AA0B0" stroke-width="2"/>');
/* ---------- MUSIK ---------- */
add('Musik', 'gitar', 'Gitar', '<path d="M62 38L90 10M82 6l12 12" fill="none" stroke-width="6"/><path d="M40 90C14 90 8 70 20 58c-4-14 4-22 18-20 18-2 28 8 24 24 6 12 4 28-22 28z" fill="#E8903A"/><circle cx="40" cy="64" r="8" fill="#1B2540"/><path d="M52 52l24-24" stroke-width="3" fill="none"/>');
add('Musik', 'drum', 'Drum', '<ellipse cx="50" cy="34" rx="38" ry="14" fill="#F3EFE6"/><path d="M12 34v34q0 16 38 16t38-16V34q0 14-38 14T12 34z" fill="#E5484D"/><path d="M26 52l10 26M50 56v30M74 52L64 78" fill="none" stroke="#fff" stroke-width="3" opacity=".8"/><path d="M28 4l16 22M74 4L58 26" fill="none" stroke="#FFC857" stroke-width="5"/>');
add('Musik', 'mikrofon', 'Mikrofon', '<rect x="34" y="6" width="32" height="48" rx="16" fill="#AEB6C8"/><path d="M34 22h32M34 34h32" fill="none" stroke-width="2.5"/><path d="M22 42q0 28 28 28t28-28" fill="none"/><path d="M50 70v18M34 90h32" fill="none"/>');
add('Musik', 'headphone', 'Headphone', '<path d="M16 62V50C16 24 32 12 50 12s34 12 34 38v12" fill="none" stroke-width="6"/><rect x="8" y="52" width="22" height="34" rx="9" fill="#FF6B3D"/><rect x="70" y="52" width="22" height="34" rx="9" fill="#FF6B3D"/>');
/* ---------- FASHION ---------- */
add('Fashion', 'topi', 'Topi', '<path d="M18 62q0-40 32-40t32 40z" fill="#4C97FF"/><path d="M12 62h76q8 0 8 8t-12 8H18q-14-4-6-16z" fill="#2E73D9"/><circle cx="50" cy="20" r="5" fill="#FFC857" stroke-width="2.5"/>');
add('Fashion', 'kacamata', 'Kacamata', '<circle cx="28" cy="52" r="20" fill="#BDEBFF" opacity=".9"/><circle cx="72" cy="52" r="20" fill="#BDEBFF" opacity=".9"/><path d="M48 50q2-4 4 0M8 46L2 36M92 46l6-10" fill="none" stroke-width="5"/>');
add('Fashion', 'sepatu', 'Sepatu', '<path d="M8 40h26q4 20 22 22l30 6q8 2 8 12v6H8z" fill="#E5484D"/><path d="M8 78h86" stroke="#fff" stroke-width="6" fill="none"/><path d="M26 50h10M30 58h10M36 66h10" fill="none" stroke="#fff" stroke-width="3"/>');
add('Fashion', 'kaos', 'Kaos', '<path d="M32 10q18 14 36 0l28 18-12 18-12-6v48H28V40l-12 6L4 28z" fill="#FF8FB1"/><circle cx="50" cy="52" r="9" fill="#FFC857" stroke-width="2.5"/>');
/* ---------- BANGUNAN ---------- */
add('Bangunan', 'rumah', 'Rumah', '<path d="M12 48L50 12l38 36z" fill="#E5484D"/><rect x="20" y="46" width="60" height="44" fill="#FFE3C2"/><rect x="42" y="60" width="18" height="30" rx="3" fill="#8A5A34"/><rect x="26" y="54" width="12" height="12" fill="#BDEBFF" stroke-width="2.5"/><rect x="64" y="54" width="12" height="12" fill="#BDEBFF" stroke-width="2.5"/>');
add('Bangunan', 'kastil', 'Kastil', '<rect x="10" y="40" width="22" height="52" fill="#AEB6C8"/><rect x="68" y="40" width="22" height="52" fill="#AEB6C8"/><rect x="28" y="52" width="44" height="40" fill="#C7CEDD"/><path d="M8 40V28h6v6h6v-6h6v6h6v-6h6v12zM66 40V28h6v6h6v-6h6v6h6v-6h6v12z" fill="#AEB6C8" stroke-width="2.5"/><path d="M40 92V74q10-12 20 0v18z" fill="#6B4423"/><path d="M50 6v22M50 8l16 6-16 6z" fill="#E5484D" stroke-width="2.5"/>');
add('Bangunan', 'toko', 'Toko', '<rect x="12" y="38" width="76" height="52" fill="#FFE3C2"/><path d="M8 38l8-26h68l8 26z" fill="#E5484D"/><path d="M8 38q8 12 14 0t14 0 14 0 14 0 14 0 14 0" fill="#fff" stroke-width="2.5"/><rect x="40" y="56" width="20" height="34" rx="3" fill="#4C97FF"/><rect x="18" y="52" width="16" height="16" fill="#BDEBFF" stroke-width="2.5"/><rect x="66" y="52" width="16" height="16" fill="#BDEBFF" stroke-width="2.5"/>');
/* ---------- HURUF & ANGKA ---------- */
(function () {
  const cols = ['#FF6B3D', '#4C97FF', '#1FA58E', '#9966FF', '#E64980', '#F2B01E', '#2FBF71'];
  const mk = (g, id, label, nm, i) => add(g, id, nm, `<rect x="10" y="10" width="80" height="80" rx="22" fill="${cols[i % cols.length]}"/><text x="50" y="68" font-size="56" font-weight="800" text-anchor="middle" fill="#fff" stroke="none" font-family="Arial,Helvetica,sans-serif">${label}</text>`);
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach((l, i) => mk('Huruf & Angka', 'h_' + l, l, 'Huruf ' + l, i));
  '0123456789'.split('').forEach((l, i) => mk('Huruf & Angka', 'n_' + l, l, 'Angka ' + l, i + 3));
})();

KB.GENRES_SPRITE = ['Semua', 'Hewan', 'Karakter', 'Fantasi', 'Makanan', 'Luar angkasa', 'Transportasi', 'Alam', 'Bangunan', 'Musik', 'Fashion', 'Benda', 'Olahraga', 'Huruf & Angka'];
KB.SPRITES = S;
KB.SPRITE_BY_ID = {};
S.forEach(s => { KB.SPRITE_BY_ID[s.id] = s; });
KB.custom = {};                       // gambar unggahan pengguna: id -> {name, uri}
KB.spriteName = id => (KB.SPRITE_BY_ID[id] && KB.SPRITE_BY_ID[id].name) || (KB.custom[id] && KB.custom[id].name) || id;
KB.spriteUri = id => KB.SPRITE_BY_ID[id]
  ? 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' + KB.SPRITE_BY_ID[id].svg + '</svg>')
  : (KB.custom[id] ? KB.custom[id].uri : '');
KB.IMG = {};
KB.img = id => {
  if (!KB.IMG[id] || KB.IMG[id].__src !== KB.spriteUri(id)) {
    const i = new Image(); i.__src = KB.spriteUri(id); i.onload = () => KB.onImg && KB.onImg(); i.src = i.__src; KB.IMG[id] = i;
  }
  return KB.IMG[id];
};

/* ================= LATAR ================= */
const R = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
const C = (c, col, x, y, r) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const GR = (c, y0, y1, a, b) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, y0, 480, y1 - y0); };
const P = (c, col, pts) => { c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); };
const RNG = seed => { let s = seed; return () => (s = (s * 9301 + 49297) % 233280) / 233280; };
const cloud = (c, x, y, s) => { c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 22 * s, 0, 7); c.arc(x + 24 * s, y + 6 * s, 18 * s, 0, 7); c.arc(x - 24 * s, y + 8 * s, 16 * s, 0, 7); c.fill(); };
const stars = (c, n, seed, h) => { const r = RNG(seed); c.fillStyle = '#fff'; for (let i = 0; i < n; i++) { c.globalAlpha = .4 + r() * .6; c.beginPath(); c.arc(r() * 480, r() * h, r() * 1.5 + .3, 0, 7); c.fill(); } c.globalAlpha = 1; };
const tree = (c, x, y, s, col) => { P(c, '#6B4423', [[x - 3 * s, y], [x + 3 * s, y], [x + 3 * s, y - 16 * s], [x - 3 * s, y - 16 * s]]); P(c, col, [[x - 16 * s, y - 12 * s], [x + 16 * s, y - 12 * s], [x, y - 44 * s]]); P(c, col, [[x - 12 * s, y - 28 * s], [x + 12 * s, y - 28 * s], [x, y - 58 * s]]); };
const grid = c => { c.strokeStyle = '#EFE6D3'; c.lineWidth = 1; for (let i = 0; i <= 480; i += 40) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 360); c.stroke(); } for (let j = 0; j <= 360; j += 40) { c.beginPath(); c.moveTo(0, j); c.lineTo(480, j); c.stroke(); } c.strokeStyle = '#DCCFB4'; c.beginPath(); c.moveTo(240, 0); c.lineTo(240, 360); c.moveTo(0, 180); c.lineTo(480, 180); c.stroke(); };
const B = [];
const bd = (genre, id, name, draw) => B.push({ id, name, genre, draw });

bd('Polos', 'putih', 'Kertas petak', c => { R(c, '#FFFDF8', 0, 0, 480, 360); grid(c); });
bd('Polos', 'krem', 'Krem polos', c => { R(c, '#FFF3E2', 0, 0, 480, 360); });
bd('Polos', 'biru', 'Biru lembut', c => { GR(c, 0, 360, '#4C97FF', '#A9D3FF'); });
bd('Polos', 'papan', 'Papan tulis', c => { R(c, '#8A5A34', 0, 0, 480, 360); R(c, '#2F5D50', 14, 14, 452, 332); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3; c.beginPath(); c.moveTo(40, 120); c.lineTo(200, 120); c.moveTo(40, 160); c.lineTo(150, 160); c.stroke(); R(c, '#E9E2D0', 40, 330, 60, 10); });
bd('Alam', 'langit', 'Langit siang', c => { GR(c, 0, 360, '#8FD3FF', '#EAF7FF'); cloud(c, 90, 70, 1); cloud(c, 300, 50, 1.3); cloud(c, 400, 110, .8); R(c, '#7BC74D', 0, 300, 480, 60); R(c, '#5FAE35', 0, 300, 480, 8); });
bd('Alam', 'padang', 'Padang rumput', c => { R(c, '#BFE6A0', 0, 0, 480, 360); c.fillStyle = '#A5D883'; for (let i = 0; i < 14; i++) c.fillRect((i * 83) % 480, (i * 57) % 360, 26, 6); R(c, '#8FCB68', 0, 0, 480, 16); });
bd('Alam', 'pantai', 'Pantai', c => { GR(c, 0, 150, '#7FD4FF', '#D6F1FF'); C(c, '#FFD84D', 400, 70, 34); R(c, '#3FA9F5', 0, 150, 480, 80); c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 3; for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(i * 64, 175 + (i % 2) * 14); c.quadraticCurveTo(i * 64 + 16, 165, i * 64 + 32, 175 + (i % 2) * 14); c.stroke(); } R(c, '#F4DDA0', 0, 225, 480, 135); });
bd('Alam', 'gunung', 'Gunung', c => { GR(c, 0, 360, '#A8DCFF', '#F2FAFF'); cloud(c, 380, 60, .8); P(c, '#7C8DB5', [[0, 300], [130, 110], [260, 300]]); P(c, '#98A8CC', [[160, 300], [320, 80], [480, 300]]); P(c, '#fff', [[110, 140], [130, 110], [150, 140], [138, 134], [128, 144], [120, 134]]); P(c, '#fff', [[290, 118], [320, 80], [350, 118], [334, 110], [318, 124], [304, 110]]); R(c, '#5FAE35', 0, 296, 480, 64); });
bd('Alam', 'hutan', 'Hutan', c => { GR(c, 0, 360, '#CFEFD0', '#7FC48A'); [[40, 330, 1.4, '#2E8B57'], [130, 340, 1.8, '#1F7A4B'], [240, 335, 1.5, '#2E8B57'], [340, 345, 2, '#1F7A4B'], [440, 330, 1.4, '#2E8B57']].forEach(t => tree(c, t[0], t[1], t[2], t[3])); R(c, '#3E8E4D', 0, 330, 480, 30); });
bd('Alam', 'salju', 'Salju', c => { GR(c, 0, 360, '#B7D8F5', '#EAF4FF'); const r = RNG(5); c.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { c.beginPath(); c.arc(r() * 480, r() * 300, 1.5 + r() * 2, 0, 7); c.fill(); } c.beginPath(); c.ellipse(120, 340, 220, 60, 0, 0, 7); c.ellipse(400, 350, 200, 50, 0, 0, 7); c.fill(); tree(c, 60, 300, 1.2, '#3E8E6A'); tree(c, 430, 310, 1.4, '#3E8E6A'); });
bd('Alam', 'gurun', 'Gurun', c => { GR(c, 0, 360, '#FFD9A0', '#FFF1D6'); C(c, '#FFB347', 90, 90, 36); c.fillStyle = '#F2C27A'; c.beginPath(); c.ellipse(120, 360, 260, 90, 0, 0, 7); c.fill(); c.fillStyle = '#E8B066'; c.beginPath(); c.ellipse(400, 370, 240, 80, 0, 0, 7); c.fill(); R(c, '#4C9F58', 350, 230, 14, 70); R(c, '#4C9F58', 332, 250, 12, 30); R(c, '#4C9F58', 332, 270, 30, 10); R(c, '#4C9F58', 366, 246, 12, 26); });
bd('Waktu', 'malam', 'Malam berbintang', c => { GR(c, 0, 360, '#0E1430', '#26355E'); stars(c, 70, 7, 300); C(c, '#FFE9A8', 400, 70, 28); C(c, '#18224A', 412, 62, 26); R(c, '#0B1026', 0, 320, 480, 40); });
bd('Waktu', 'senja', 'Senja', c => { GR(c, 0, 360, '#4B3F8F', '#FF9E5E'); C(c, '#FFD27A', 240, 250, 60); R(c, '#2B2250', 0, 270, 480, 90); P(c, '#2B2250', [[0, 270], [60, 230], [120, 270]]); P(c, '#2B2250', [[300, 270], [380, 210], [460, 270]]); stars(c, 30, 11, 140); });
bd('Luar angkasa', 'angkasa', 'Luar angkasa', c => { R(c, '#090B1A', 0, 0, 480, 360); stars(c, 90, 3, 360); C(c, '#FF6B3D', 90, 270, 46); C(c, '#E5532A', 75, 258, 12); C(c, '#E5532A', 105, 290, 9); C(c, '#3CCDB3', 400, 80, 24); c.strokeStyle = '#FFC857'; c.lineWidth = 4; c.beginPath(); c.ellipse(400, 80, 40, 10, -.4, 0, 7); c.stroke(); });
bd('Luar angkasa', 'bulanperm', 'Permukaan bulan', c => { R(c, '#0A0D1E', 0, 0, 480, 360); stars(c, 70, 9, 240); C(c, '#4C97FF', 360, 90, 40); C(c, '#4CCB6A', 350, 80, 14); C(c, '#4CCB6A', 376, 104, 10); c.fillStyle = '#B8BCC8'; c.beginPath(); c.ellipse(240, 400, 360, 130, 0, 0, 7); c.fill(); C(c, '#9AA0B0', 140, 290, 22); C(c, '#9AA0B0', 330, 300, 16); C(c, '#9AA0B0', 250, 280, 10); });
bd('Tempat', 'kota', 'Kota', c => { GR(c, 0, 360, '#8FD3FF', '#FFE8CC'); const r = RNG(3); for (let i = 0; i < 9; i++) { const w = 40 + r() * 30, h = 90 + r() * 140, x = i * 55; R(c, i % 2 ? '#5B6B9A' : '#46557F', x, 330 - h, w, h); c.fillStyle = '#FFE08A'; for (let y = 340 - h; y < 320; y += 22) for (let xx = x + 8; xx < x + w - 8; xx += 14) c.fillRect(xx, y, 6, 9); } R(c, '#3A4260', 0, 330, 480, 30); });
bd('Tempat', 'kamar', 'Kamar', c => { R(c, '#FFE3C2', 0, 0, 480, 250); R(c, '#C98A55', 0, 250, 480, 110); R(c, '#fff', 300, 50, 110, 100); R(c, '#8FD3FF', 308, 58, 94, 84); c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.moveTo(355, 58); c.lineTo(355, 142); c.moveTo(308, 100); c.lineTo(402, 100); c.stroke(); R(c, '#FF6B3D', 40, 200, 150, 50); R(c, '#FF9E7A', 40, 180, 150, 26); });
bd('Tempat', 'kelas', 'Ruang kelas', c => { R(c, '#E8F1DD', 0, 0, 480, 270); R(c, '#C9A06A', 0, 270, 480, 90); R(c, '#2F5D50', 90, 40, 300, 130); c.strokeStyle = '#8A5A34'; c.lineWidth = 8; c.strokeRect(90, 40, 300, 130); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 3; c.beginPath(); c.moveTo(120, 80); c.lineTo(260, 80); c.moveTo(120, 110); c.lineTo(220, 110); c.stroke(); });
bd('Tempat', 'laut', 'Bawah laut', c => { GR(c, 0, 360, '#3FA9F5', '#0B4F8A'); const r = RNG(2); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2; for (let i = 0; i < 16; i++) { c.beginPath(); c.arc(r() * 480, r() * 340, 3 + r() * 7, 0, 7); c.stroke(); } c.strokeStyle = '#2FBF71'; c.lineWidth = 7; c.lineCap = 'round'; [[60, 360], [110, 360], [380, 360], [430, 360]].forEach(p => { c.beginPath(); c.moveTo(p[0], p[1]); c.quadraticCurveTo(p[0] + 14, p[1] - 40, p[0], p[1] - 80); c.stroke(); }); R(c, '#F4DDA0', 0, 335, 480, 25); });
bd('Tempat', 'jalan', 'Jalan raya', c => { GR(c, 0, 220, '#8FD3FF', '#E6F6FF'); cloud(c, 120, 60, 1); cloud(c, 350, 90, .9); R(c, '#7BC74D', 0, 190, 480, 40); R(c, '#4A5068', 0, 230, 480, 130); c.fillStyle = '#FFE08A'; for (let i = 0; i < 6; i++) c.fillRect(i * 90 + 20, 292, 50, 8); });
bd('Olahraga', 'lapbola', 'Lapangan bola', c => { for (let i = 0; i < 8; i++) R(c, i % 2 ? '#4CAF50' : '#58BD5B', i * 60, 0, 60, 360); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 4; c.strokeRect(20, 20, 440, 320); c.beginPath(); c.moveTo(240, 20); c.lineTo(240, 340); c.stroke(); c.beginPath(); c.arc(240, 180, 46, 0, 7); c.stroke(); c.strokeRect(20, 110, 70, 140); c.strokeRect(390, 110, 70, 140); });
bd('Olahraga', 'lapbasket', 'Lapangan basket', c => { R(c, '#D9A066', 0, 0, 480, 360); c.fillStyle = 'rgba(0,0,0,.05)'; for (let i = 0; i < 12; i++) c.fillRect(i * 40, 0, 20, 360); c.strokeStyle = '#fff'; c.lineWidth = 4; c.strokeRect(20, 20, 440, 320); c.beginPath(); c.moveTo(240, 20); c.lineTo(240, 340); c.stroke(); c.beginPath(); c.arc(240, 180, 40, 0, 7); c.stroke(); c.strokeRect(20, 120, 90, 120); c.strokeRect(370, 120, 90, 120); });

KB.GENRES_BD = ['Semua', 'Polos', 'Alam', 'Waktu', 'Luar angkasa', 'Tempat', 'Olahraga'];
KB.BACKDROPS = B;
KB.BD_BY_ID = {}; B.forEach(b => { KB.BD_BY_ID[b.id] = b; });
KB.bdThumbs = {};
KB.bdThumb = id => {
  if (!KB.BD_BY_ID[id]) id = 'putih';   /* id tak dikenal (mis. dari proyek impor) tidak boleh membuat crash */
  if (KB.bdThumbs[id]) return KB.bdThumbs[id];
  const cv = document.createElement('canvas'); cv.width = 480; cv.height = 360;
  KB.BD_BY_ID[id].draw(cv.getContext('2d'));
  const t = document.createElement('canvas'); t.width = 120; t.height = 90; t.getContext('2d').drawImage(cv, 0, 0, 120, 90);
  return (KB.bdThumbs[id] = t.toDataURL('image/png'));
};

/* ================= SUARA (sintesis WebAudio) ================= */
const SN = [];
const sn = (genre, id, name, o) => SN.push(Object.assign({ id, name, genre }, o));
sn('Efek', 'pop', 'Pop', { t: [['sine', 700, 180, .12, .4]] });
sn('Efek', 'ding', 'Ding', { t: [['sine', 1320, 1320, .55, .3], ['sine', 1980, 1980, .4, .12]] });
sn('Efek', 'sirene', 'Sirene', { t: [['sine', 500, 900, .4, .22], ['sine', 900, 500, .4, .22, .4]] });
sn('Efek', 'ledakan', 'Ledakan', { noise: .6, gain: .5 });
sn('Game', 'koin', 'Koin', { t: [['square', 988, 988, .07, .14], ['square', 1319, 1319, .3, .14, .07]] });
sn('Game', 'laser', 'Laser', { t: [['sawtooth', 1500, 200, .25, .14]] });
sn('Game', 'naik', 'Naik level', { t: [['square', 392, 392, .1, .12], ['square', 523, 523, .1, .12, .1], ['square', 659, 659, .1, .12, .2], ['square', 784, 784, .3, .12, .3]] });
sn('Game', 'kalah', 'Game over', { t: [['sawtooth', 440, 110, .7, .16]] });
sn('Hewan', 'kicau', 'Kicau burung', { t: [['sine', 2200, 3000, .08, .14], ['sine', 3000, 2400, .08, .14, .12], ['sine', 2400, 3200, .1, .14, .26]] });
sn('Hewan', 'meong', 'Meong', { t: [['triangle', 500, 800, .15, .24], ['triangle', 800, 450, .35, .24, .15]] });
sn('Hewan', 'kodok', 'Kodok', { t: [['square', 120, 90, .12, .18], ['square', 130, 95, .12, .18, .18]] });
sn('Musik', 'drum', 'Drum', { t: [['sine', 150, 40, .28, .6]] });
sn('Musik', 'tepuk', 'Tepuk tangan', { noise: .12, gain: .4 });
sn('Musik', 'snare', 'Snare', { noise: .18, gain: .35, t: [['triangle', 220, 120, .1, .3]] });
sn('Musik', 'hihat', 'Hi-hat', { noise: .05, gain: .22 });
KB.SOUNDS = SN.filter(s => s.id !== 'snare' && s.id !== 'hihat');
KB.SOUNDS_ALL = SN;
KB.SND_BY_ID = {}; SN.forEach(s => { KB.SND_BY_ID[s.id] = s; });
KB.GENRES_SND = ['Semua', 'Efek', 'Game', 'Hewan', 'Musik'];
KB.audio = null;
KB.ac = () => {
  try { KB.audio = KB.audio || new (window.AudioContext || window.webkitAudioContext)(); if (KB.audio.state === 'suspended') KB.audio.resume(); } catch (e) {}
  return KB.audio;
};
KB.tone = (type, f0, f1, dur, gain, delay) => {
  const ac = KB.ac(); if (!ac) return;
  const t0 = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(Math.max(20, f0), t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(.0002, gain), t0 + .01); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
  o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + dur + .02);
};
KB.noise = (dur, gain) => {
  const ac = KB.ac(); if (!ac) return;
  const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(), g = ac.createGain(); g.gain.value = gain; s.buffer = buf; s.connect(g); g.connect(ac.destination); s.start();
};
KB.playSound = (id, vol) => {
  const s = KB.SND_BY_ID[id]; if (!s) return 0;
  const v = Math.max(0, Math.min(1, (vol == null ? 100 : vol) / 100));
  let dur = 0;
  (s.t || []).forEach(x => { KB.tone(x[0], x[1], x[2], x[3], x[4] * v, x[5] || 0); dur = Math.max(dur, (x[5] || 0) + x[3]); });
  if (s.noise) { KB.noise(s.noise, (s.gain || .4) * v); dur = Math.max(dur, s.noise); }
  return dur * 1000;
};
})(window.KB);

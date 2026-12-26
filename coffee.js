// Original illustration. Placement in the demo is calibrated to this viewBox.
const coffeeArt=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
<defs>
  <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#252946"/><stop offset=".55" stop-color="#ae6472"/><stop offset="1" stop-color="#feb072"/></linearGradient>
  <linearGradient id="table" x2=".05" y2="1"><stop stop-color="#d48156"/><stop offset="1" stop-color="#643643"/></linearGradient>
  <linearGradient id="ceramic"><stop stop-color="#ffd799"/><stop offset=".33" stop-color="#ee8659"/><stop offset=".76" stop-color="#ac4543"/><stop offset="1" stop-color="#702f3c"/></linearGradient>
  <linearGradient id="steel"><stop stop-color="#e7c597"/><stop offset=".2" stop-color="#829196"/><stop offset=".8" stop-color="#314358"/><stop offset="1" stop-color="#172334"/></linearGradient>
  <pattern id="windows" width="26" height="35" patternUnits="userSpaceOnUse"><path fill="#a5676a" d="M4 3h12v17H4z"/><path fill="#d88661" d="M4 3h12v4H4z"/></pattern>
  <filter id="blur"><feGaussianBlur stdDeviation="6"/></filter>
</defs>
<rect width="800" height="500" fill="url(#sky)"/>
<circle cx="176" cy="150" r="49" fill="#ffce85"/>
<path fill="#854f65" d="M0 132l55 13 51 65 83-35 86-47 70 20 74-32 114 61 95-25 74-49 98 66v239H0"/>
<path fill="#453950" d="M0 124h60v115h23v-54h59v75h59v-48h85V97h93v109h131V117h120v98h28V46h74v136h68v250H0"/>
<path fill="url(#windows)" d="M0 131h55v131H0zM288 105h84v137h-84zM513 126h109v131H513zM662 55h68v195h-68z"/>
<path fill="#25273c" d="M0 299l74-45h135l45 38v96H0m230-120h196v130H230m284-94h71v-48h215v142H514"/>
<path fill="#ffc57c" d="M96 308h67v42H96zM293 133h9v24h-9zm27 0h37v24h-37zm349-60h31v15h-31zM560 213h16v14h-16zm76 72h61v16h-61z"/>
<g stroke="#242136" fill="none"><path stroke-width="6" d="M76 151v220M43 165h69m-60 13h52"/><path stroke-width="2" d="M0 142Q165 257 407 131M0 152Q160 269 397 150M800 120Q545 237 418 182"/></g>
<g fill="#241f30"><path d="M215 0h26v395h-26zM582 0h32v395h-32zM0 364h800v39H0z"/></g>
<path d="M0 366h800M218 0v362M585 0v362" stroke="#b66b51" stroke-width="4"/>
<path fill="url(#table)" d="M0 397h800v103H0z"/>
<path stroke="#693642" opacity=".7" stroke-width="2" d="M0 422h800M0 478h800M215 397L95 500m525-103 115 103"/>
<ellipse fill="#422534" cx="466" cy="445" rx="230" ry="25"/>
<path fill="#171d2b" stroke="#151927" stroke-width="8" stroke-linejoin="round" d="M274 427h202V112H301V93h219v334h28l11 18H266z"/>
<path fill="#894945" d="M267 426h288v13H267z"/>
<path stroke="#dc8c5b" stroke-width="4" d="M267 426h288M478 131v284"/>
<path fill="url(#steel)" d="M278 74L382 195h36L522 74z"/>
<path d="M278 71l27-22 39 5 36-17 39 13 36-9 31 18 36 12z" fill="#ffefca"/>
<path stroke="#ffe1a1" stroke-width="5" opacity=".7" d="M308 80l81 108M348 82l48 105M389 89l12 94"/>
<path fill="url(#ceramic)" d="M266 71q0-10 12-10h244q10 0 10 10v8H266z"/>
<rect x="380" y="188" width="40" height="14" rx="4" fill="#192338"/>
<path fill="none" stroke="#9b4543" stroke-width="19" d="M469 349C572 306 537 413 456 394"/>
<path fill="url(#ceramic)" d="M310 318Q315 428 370 431h60Q485 428 490 318"/>
<ellipse cx="400" cy="318" rx="90" ry="18" fill="#ffe0a4"/>
<ellipse cx="400" cy="320" rx="82" ry="13.5" fill="#542a2a"/>
<ellipse cx="400" cy="322" rx="75" ry="11" fill="#281724"/>
<path fill="none" stroke="#fcd69b" stroke-width="5" d="M324 344q4 34 20 52"/>
<path d="M387 370q15-20 26-1t-12 24q-24-2-14-23" fill="#ffdda1"/>
<path d="M405 363q7 10-5 15t-4 14" fill="none" stroke="#b15140" stroke-width="3"/>
<g fill="#142333"><path d="M664 382Q556 256 641 283q28 7 23 99M654 369q3-178 45-152t-45 152M664 374q66-156 116-98t-116 98M673 378q85-77 127-43v53z"/></g>
<path fill="#365056" d="M609 354h132l-13 83q-37 15-105 0z"/><path fill="#50706d" d="M609 354h36l9 89-31-6z"/>
<path d="M605 354h137" stroke="#edaf76" stroke-width="6"/>
<g fill="#361e29" stroke="#96534b" stroke-width="3"><ellipse cx="174" cy="448" rx="18" ry="10" transform="rotate(28 174 448)"/><ellipse cx="211" cy="434" rx="16" ry="10" transform="rotate(-20 211 434)"/><ellipse cx="207" cy="464" rx="16" ry="10"/></g>
</svg>`;

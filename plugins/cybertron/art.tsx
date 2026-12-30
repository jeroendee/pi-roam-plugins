// A cel-shaded mechanical moon over a city of circuit towers.
export function Skyline() {
  return <svg viewBox="0 0 520 180" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    <defs>
      <radialGradient id="ctSky" cx="68%" cy="100%" r="80%">
        <stop stopColor="#ff887a"/><stop offset=".45" stopColor="#8142af"/><stop offset="1" stopColor="#191c49"/>
      </radialGradient>
      <clipPath id="ctMoon"><circle cx="374" cy="116" r="99"/></clipPath>
      <pattern id="ctPlate" width="48" height="32" patternUnits="userSpaceOnUse" patternTransform="rotate(-22)">
        <path d="M0 2H32V18H48M10 2V32M15 12H27M16 20H29V32" stroke="#0d183d" strokeWidth="3" fill="none"/>
        <path d="M0 0H32M12 4V24" stroke="#9acaff" fill="none"/>
        <path d="M18 7h8M37 24h6" stroke="#ffcf88" strokeWidth="2"/>
      </pattern>
    </defs>
    <rect width="520" height="180" fill="url(#ctSky)"/>
    {Array.from({length:84},(_,i)=><circle key={i} cx={i*79%519} cy={i*i*31%157} r={i%4===0?1.2:.6} fill="#fff"/>)}
    <path d="M230 34l2 9 10 2-10 1-2 10-2-10-10-1 10-2Z" fill="#8dffff"/>
    <circle cx="374" cy="116" r="101" fill="#60dbff"/>
    <g clipPath="url(#ctMoon)">
      <circle cx="374" cy="116" r="99" fill="#5377be"/>
      <circle cx="409" cy="140" r="113" fill="#233467"/>
      <rect x="270" width="210" height="180" fill="url(#ctPlate)"/>
      <g transform="translate(353 87) rotate(-23) scale(.8 1)" stroke="#101638" fill="none">
        {[82,56,39,23].map(r=><circle key={r} r={r} strokeWidth="8"/>)}
        <circle r="56" stroke="#75ccff" strokeDasharray="40 8 13 3" strokeWidth="3"/>
        <path d="M-111 0H110M0-110V110" strokeWidth="15"/>
        <path d="M-111 0H110M0-110V110" stroke="#f99567" strokeWidth="3"/>
        <circle r="23" stroke="#859dd9" strokeWidth="5" fill="#111738"/>
        <circle r="13" stroke="#f47355" strokeWidth="5" fill="#ffe8a6"/>
      </g>
    </g>
    {Array.from({length:29},(_,i)=> <g key={i} transform={`translate(${i*19} ${172-(i*37%43)-(i===13||i===25?58:0)})`}>
      <path fill="#11132e" stroke="#a37de0" d="M0 110V5L5 0H9V-13H11V0H16V12H22V110"/>
      <path stroke="#5261ac" strokeWidth="4" d="M4 8V62"/><path stroke="#ffbd83" strokeDasharray="3 4" strokeWidth="4" d="M11 7V42"/>
    </g>)}
  </svg>;
}

export function Crest() {
  return <svg viewBox="0 0 64 64" aria-hidden="true" fill="#ff4554">
    <path d="M3 4L19 12 23 5H41L45 12 61 4 57 42 39 60H25L7 42Z" stroke="#ffd6cc" strokeWidth="2"/>
    <path fill="#181936" d="M8 11L24 20 29 31 12 26ZM56 11L40 20 35 31 52 26ZM12 31L24 36 27 49 17 42ZM52 31L40 36 37 49 47 42ZM26 12H38L32 23ZM25 54L32 46 39 54Z"/>
    <path fill="#88faff" d="M13 21L24 25 25 28 14 25ZM51 21L40 25 39 28 50 25Z"/>
  </svg>;
}

'use strict';
// Дом, год по Домсканеру, год по Новострой-М, оценка до станции (мин).
const reference = [
  [18,1960,1960,8],[24,1951,1951,6],[26,1966,1940,7],[28,1958,1957,6],
  [34,1940,1940,7],[40,1958,1958,8],[42,1957,1957,9],[46,1939,1939,11],
  [48,1939,1939,12],[50,1957,1956,11],[52,1939,1939,13],[54,1939,1939,12]
].map(([n,a,b,minutes])=>({
  id:'ref'+n, n, address:'Фрунзенская набережная, '+n, years:[a,b], minutes,
  station:n===54?'Ленинский проспект':'Фрунзенская',
  url:'https://www.novostroy-m.ru/dom/frunzenskaya-nab-'+n
}));
const registry = 'https://domscanner.ru/houses/moskva/nab-frunzenskaya-aeae2d8/';

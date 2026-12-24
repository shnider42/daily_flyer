// Pocket Golf · a compact routing book, in yards. These are playable interpretations,
// not surveyed terrain. “d” advances from the tee, “x” is right of the player's line.
// The major cards use the published championship yardages for 2026.
// Masters tournament Media Guide p23, PGA of America Aronimink course guide,
// USGA Fast Facts 2026 U.S. Open and The Open's Royal Birkdale course guide.
function course(name, location, style, pars, lengths, turns, major='', names='') {
  const yards = lengths.split(' ').map(Number), offsets = turns.split(' ').map(Number)
  const titles=names.split('|')
  const holes = [...pars.replaceAll(' ','')].map((n,i)=>({
    par:Number(n), yards:yards[i], turn:offsets[i], name:titles[i]||('Hole '+(i+1))
  }))
  return {name,location,style,holes,major,par:holes.reduce((n,h)=>n+h.par,0),yards:yards.reduce((n,d)=>n+d,0)}
}
// Last series in each record is lateral offset at the pin. A negative value
// indicates a left turn. The shot planner can follow center(d) or cut across.
export const courses=[
  course('Augusta National','Augusta, Georgia','azalea','454343454 443545344',
    '445 585 350 240 495 180 450 570 460 495 520 155 545 440 550 170 450 465',
    '37 -81 -9 0 -63 1 3 -43 -54 -96 36 0 -116 -15 8 0 -6 83','The Masters',
    'Tea Olive|Pink Dogwood|Flowering Peach|Flowering Crab Apple|Magnolia|Juniper|Pampas|Yellow Jasmine|Carolina Cherry|Camellia|White Dogwood|Golden Bell|Azalea|Chinese Fir|Firethorn|Redbud|Nandina|Holly'),
  course('Aronimink','Newtown Square, Pennsylvania','parkland','444434435 444434534',
    '434 413 455 457 171 402 431 242 605 472 425 466 385 216 546 555 229 490',
    '0 -75 29 -18 0 64 51 0 0 -29 8 -22 16 0 -35 18 0 -20','PGA Championship',
    'Apache|Pueblo|Navajo|Seminole|Mohawk|Comanche|Shawnee|Sitting Bull|Kickapoo|Cherokee|Kiowea|Saginaw|Blackfoot|Iroquois|Lenape|Sioux|Seneca|Aronimink'),
  course('Shinnecock Hills','Southampton, New York','heath','434454344 434444534',
    '394 252 501 476 592 495 187 440 482 415 157 469 371 520 409 614 176 490',
    '18 0 58 -15 42 -13 0 -42 -5 44 0 -25 14 -30 26 -68 0 -23','U.S. Open',
    'Westward Ho|Plateau|Peconic|Pump House|Montauk|Pond|Redan|Lowlands|Ben Nevis|Eastward Ho|Hill Head|Tuckahoe|Road Side|Thom’s Elbow|Sebonac|Shinnecock|Eden|Home'),
  course('Royal Birkdale','Southport, England','links','444344344 443453454',
    '447 419 450 219 321 514 151 459 414 397 434 186 502 602 241 393 566 508',
    '-39 36 20 0 69 74 0 -15 90 -58 21 0 25 56 0 -33 -63 0','The Open'),
  course('Pebble Beach','Monterey Peninsula, California','coast','454435344 443454435',
    '378 509 397 333 189 498 107 416 483 444 370 202 401 559 393 400 182 541',
    '22 38 -69 9 0 42 0 74 33 23 -16 0 -18 78 -11 34 0 -93'),
  course('TPC Sawgrass','Ponte Vedra Beach, Florida','tropical','453444435 454344534',
    '424 555 182 387 469 413 450 236 601 419 573 365 183 485 470 537 141 462',
    '28 -66 0 -9 47 15 -29 0 -62 -52 64 -36 0 -13 35 62 0 -79'),
  course('St Andrews · Old Course','Fife, Scotland','links','444454434 434454444',
    '376 453 397 480 568 412 371 175 352 386 174 348 465 618 455 423 495 357',
    '0 32 -27 11 49 -24 41 0 2 -25 0 32 15 -54 -17 -8 51 0','',
    'Burn|Dyke|Cartgate (Out)|Ginger Beer|Hole O’Cross (Out)|Heathery (Out)|High (Out)|Short|End|Bobby Jones|High (In)|Heathery (In)|Hole O’Cross (In)|Long|Cartgate (In)|Corner of the Dyke|Road|Tom Morris'),
  course('The Country Club','Brookline, Massachusetts','parkland','434443454 434454344',
    '488 215 499 493 310 192 375 557 427 499 131 473 440 619 510 202 373 451',
    '32 0 -56 49 29 0 -61 23 55 -26 0 -62 13 57 -52 0 -35 53'),
  course('Kapalua · Plantation','Maui, Hawaii','tropical','434454435 434445445',
    '520 219 424 422 526 424 522 199 550 384 161 424 383 301 541 369 550 677',
    '38 0 24 -56 -41 20 -42 0 79 -31 0 35 62 -37 -94 42 -48 -102'),
  course('Torrey Pines · South','San Diego, California','coast','443445435 434544345',
    '451 389 178 462 454 564 462 177 615 419 225 480 621 437 480 227 443 595',
    '11 -32 0 -17 36 65 -47 0 20 14 0 -37 54 -20 -65 0 -43 23'),
  course('Oakmont','Oakmont, Pennsylvania','heath','444543434 445344344',
    '488 346 462 611 408 200 485 289 472 461 400 632 182 379 507 236 312 502',
    '30 -23 -18 -55 38 0 -41 0 29 14 -13 35 0 51 20 0 10 -34'),
  course('Pinehurst No. 2','Pinehurst, North Carolina','forest','444453443 544443434',
    '402 507 387 529 576 242 424 502 191 617 483 484 385 473 202 528 205 451',
    '24 -16 -7 56 -72 0 43 74 0 -9 52 -18 14 -53 0 -77 0 -12'),
  course('Royal Portrush · Dunluce','Portrush, Northern Ireland','links','453443544 455344344',
    '416 572 174 502 382 189 606 430 431 456 475 530 191 470 418 236 405 473',
    '15 -83 0 37 72 0 54 -25 38 -35 -44 27 0 -65 57 0 -48 22','',
    'Hughie’s|Giant’s Grave|Islay|Fred Daly’s|White Rocks|Harry Colt’s|Curran Point|Dunluce|Tavern|Himalayas|P. G. Stevenson’s|Dhu Varren|Feather Bed|Causeway|Skerries|Calamity Corner|Purgatory|Babington’s'),
  course('Banff Springs','Alberta, Canada','alpine','435344535 344344445',
    '414 171 528 192 424 373 602 150 501 218 417 442 225 440 475 414 374 578',
    '-35 0 -52 0 27 33 -41 0 -85 0 57 -21 0 -18 52 39 -69 62'),
  course('TPC Scottsdale','Scottsdale, Arizona','desert','445344344 443545344',
    '410 416 554 175 453 436 215 470 464 403 469 195 595 477 552 162 332 438',
    '37 15 -62 0 40 -16 0 20 -52 36 -65 0 71 -23 -44 0 -41 -32'),
  course('Cabot Cliffs','Nova Scotia, Canada','coast','544343553 543435345',
    '569 389 371 143 325 169 574 520 113 540 372 224 362 168 541 148 319 500',
    '-16 54 -37 0 19 0 42 -75 0 -53 14 0 32 0 50 0 -48 38'),
  course('Riviera','Pacific Palisades, California','parkland','544343444 454434354',
    '503 471 434 237 419 169 409 416 420 315 584 410 439 182 443 167 577 451',
    '52 -15 29 0 -27 0 48 -10 11 -49 66 -18 -47 0 -28 0 61 -44'),
  course('Kiawah · Ocean Course','Kiawah Island, South Carolina','coast','454434534 454434534',
    '400 560 390 476 212 486 565 198 496 439 587 472 484 235 442 604 223 509',
    '-40 55 29 46 0 -19 62 0 30 -25 70 -48 25 0 -52 -18 0 31'),
  course('Emirates · Majlis','Dubai, UAE','desert','445344344 534543445',
    '469 351 601 180 451 485 186 459 488 549 169 476 550 434 190 446 359 564',
    '-26 -75 69 0 39 -18 0 36 -45 56 0 -26 87 42 0 -36 15 -97'),
  course('Royal Melbourne · West','Victoria, Australia','heath','454534344 445345344',
    '429 491 354 507 176 428 148 379 416 312 455 476 147 366 477 221 439 433',
    '-19 -71 35 28 0 -77 0 50 -31 43 -25 50 0 -58 45 0 -43 -27'),
  course('Fuji Golf Course','Yamanashi, Japan','alpine','453445344 344544354',
    '368 505 155 375 430 556 180 422 459 191 418 395 600 375 362 138 507 356',
    '-20 -51 0 69 -47 15 0 33 19 0 42 -65 37 -32 -13 0 61 -21'),
  course('Valderrama','Sotogrande, Spain','forest','443543444 453443454',
    '387 376 173 534 360 164 456 344 442 369 542 218 393 374 222 423 497 459',
    '15 -58 0 62 -19 0 47 -52 23 46 71 0 -32 60 0 -27 51 -47'),
  course('Le Golf National','Guyancourt, France','heath','435444435 434454345',
    '380 190 515 400 370 350 412 190 545 350 175 405 390 535 365 160 443 450',
    '-27 0 52 -47 35 13 -69 0 19 27 0 -48 54 32 -53 0 12 -21'),
  course('Carnoustie','Angus, Scotland','links','444445434 445354344',
    '401 435 345 375 387 520 394 167 416 446 362 479 161 476 459 245 433 444',
    '9 36 -12 53 -35 18 -17 0 25 11 -18 55 0 -28 41 0 37 -63','',
    'Cup|Gully|Jockeys Burn|Hillocks|Brae|Hogan’s Alley|Plantation|Short|Railway|South America|John Philip|Southward Ho|Whins|Spectacles|Lucky Slap|Barbie Burn|Island|Home'),
  course('Bethpage Black','Farmingdale, New York','forest','443544534 444534434',
    '429 354 158 461 423 386 525 191 385 434 421 432 559 149 430 457 195 368',
    '59 -49 0 -74 42 -26 -58 0 59 15 28 48 24 0 26 -36 0 11'),
  course('Whistling Straits','Haven, Wisconsin','coast','453454344 453444534',
    '493 597 188 494 603 409 221 506 442 391 645 163 402 396 503 568 249 520',
    '-51 44 0 -27 76 -29 0 42 -31 26 -81 0 -28 -63 55 38 0 -86'),
  course('Royal Troon · Old','Ayrshire, Scotland','links','444535434 444434534',
    '370 391 379 560 210 601 405 123 423 438 490 431 472 178 483 542 222 457',
    '-7 15 33 -48 0 -23 47 0 -64 72 -11 -44 21 0 -24 36 0 -14','',
    'Seal|Black Rock|Gyaws|Dunure|Greenan|Turnberry|Tel-El-Kebir|Postage Stamp|The Monk|Sandhills|The Railway|The Fox|Burmah|Alton|Crosbie|Well|Rabbit|Craigend'),
  course('Royal County Down','Newcastle, Northern Ireland','links','544344344 345434445',
    '539 444 475 229 440 396 144 429 483 196 442 525 446 212 468 337 433 548',
    '56 -21 18 0 64 -34 0 27 -39 0 66 32 -23 0 -59 18 43 -81'),
  course('Ballybunion · Old','County Kerry, Ireland','links','443554434 443533544',
    '403 437 215 531 550 383 421 155 457 350 467 209 494 134 208 509 408 375',
    '17 -57 0 32 65 -12 -28 0 69 13 -58 0 -43 0 0 -37 48 -20'),
  course('Leopard Creek','Malelane, South Africa','tropical','454434344 443545345',
    '419 580 448 427 164 319 215 480 476 432 375 192 552 413 598 208 448 541',
    '54 -51 13 -39 0 62 0 -74 29 23 -61 0 -26 -43 66 0 31 54'),
  course('Teeth of the Dog','La Romana, Dominican Republic','tropical','445434345 454354344',
    '404 390 551 489 176 501 229 414 602 405 604 483 201 497 374 204 463 484',
    '55 -32 -36 14 0 -16 0 -38 71 -12 38 -67 0 72 18 0 28 -37'),
  course('Southern Hills','Tulsa, Oklahoma','parkland','444453434 434534444',
    '468 500 472 377 656 214 489 251 391 441 173 456 632 230 417 527 371 491',
    '25 -45 15 -49 -75 0 28 0 -23 57 0 -67 55 0 49 -36 -63 26'),
  course('Rio Olympic','Rio de Janeiro, Brazil','heath','544353434 544434435',
    '608 484 331 192 555 187 495 168 371 581 489 522 483 230 422 323 135 587',
    '62 -34 45 0 -47 0 -29 0 48 14 -69 32 51 0 -25 -17 0 -60'),
  course('Sentosa · Serapong','Sentosa, Singapore','tropical','434544534 444434435',
    '427 168 495 587 486 444 587 216 452 402 412 493 450 202 428 412 182 563',
    '17 0 -52 65 -58 34 78 0 -21 43 -34 61 -64 0 -38 42 0 -59'),
  course('Cape Kidnappers','Hawke’s Bay, New Zealand','coast','453543434 434345544',
    '440 540 212 584 420 225 453 182 404 470 224 460 130 348 650 500 463 480',
    '25 -65 0 39 -44 0 -29 0 -16 41 0 -22 0 39 11 -46 56 14'),
  course('Wolf Creek','Mesquite, Nevada','desert','543454434 435443454',
    '579 445 227 383 490 447 302 248 390 472 215 560 350 444 125 393 562 307',
    '23 -87 0 44 -52 78 -38 0 62 52 0 84 -61 37 0 -35 75 -54')
]

// Individual championship routing notes, indexed course * 100 + hole number.
// [rise, crest(sag if negative), fairway bunkers by station (negative = left),
//  green bunkers clockwise from the front (X,l,L,A,C,B,R,r), green radii, skew].
// Elevations are deliberately moderated for playability and a low tee camera.
const plans = {
   1:[  7,-4,[285], 'L'],
   2:[-14,-6,[290], 'lr',19,13,-.32],
   3:[  3,-2,[-228,-244,-259,-274],'l',16,9,.12],
   4:[ -4,-2,[],'lr',14,16],
   5:[  7,-3,[-291,-307],'A'],
   6:[ -9,-4,[],'l',18,14,.22],
   7:[  4, 0,[],'AXlrB',14,10],
   8:[ 11,-2,[300],'',12,19],
   9:[  1,-8,[],'lL',13,17,-.26],
  10:[-23,-3,[374],'R'],
  11:[-16, 2,[],'C',13,14],
  12:[ -4,-3,[],'XAB',19,8,.12],
  13:[ -6,-4,[],'ALBC',16,13,.36],
  14:[  6,-3,[],'',17,15],
  15:[ -5, 4,[],'R',19,10,-.16],
  16:[ -2,-2,[],'RrA',12,18,-.37],
  17:[  5,-5,[],'lA'],
  18:[ 14,-2,[-286,-311],'lR',14,17,.38],

  101:[ 0,-8,[239,254,272,289],'lr',14,17,-.35],
  102:[ 1, 3,[-228,-241,-253,-267,-280,-294],'lr',17,18],
  103:[-3,-2,[-215,235,-254,269,-286,301,-316,332],'LlRr',19,10],
  104:[ 7, 0,[-220,231,-249,266,-277,283],'lrB'],
  105:[ 1,-1,[],'LlXrR',14,14],
  106:[ 7,-1,[183,198,217,236,255,-263,275,-281,294,-299,316,335,351,364],'lR'],
  107:[-1, 3,[217,234,253],'Llr'],
  108:[-8,-2,[],'LR',16,20],
  109:[14,-2,[-217,236,-251,264,-280,297,-396,415,-437,458,-477,494],'LR'],
  110:[-9,-3,[253,282],'',14,15],
  111:[ 6,-5,[-201,213,-218,230,-237,249,-256,271,-280,291,-299,307,-319,326,-346,365],'LlArRB'],
  112:[ 2,-7,[-226,239,-246,258,-271,282,-289,299,-309,322,-334,347],'Rr'],
  113:[ 1, 2,[206,-228,243,-255,271,-282,299,-316],'lrL',14,15],
  114:[-2, 0,[],'LlArRB',12,16,.52],
  115:[-4,-2,[-243,-260,-278,308],'LR',17,19],
  116:[ 0, 2,[-251,267,-290,313,422,-438],'LR',18,11],
  117:[-5,-2,[],'r',16,19],
  118:[10,-4,[288,311,332],'lR',17,19],

  201:[-9, 0,[-265,292],'LR'],
  202:[ 2,-3,[],'rR',17,18],
  203:[ 2,-4,[286],'lR'],
  204:[ 3,-4,[279,323],'l'],
  205:[ 4,-2,[-238,313,456],'r'],
  206:[-2, 3,[-248,291],'AR'],
  207:[ 1,-2,[],'lA',15,12,-.67],
  208:[ 0, 1,[-235,-264,-294],'LR'],
  209:[ 5,-6,[-228,301],'lr'],
  210:[-6,-2,[-244,301],'lR'],
  211:[ 6,-2,[],'r',11,12],
  212:[-1, 1,[250,-283,310],'lr'],
  213:[-7, 0,[262,-285],'r'],
  214:[-6,-7,[-232,307],'lRr'],
  215:[-5, 2,[-284,317],'LlXrRA',16,13],
  216:[ 1,-3,[-264,311,514],'lRr',11,17],
  217:[-1,-2,[],'LR'],
  218:[ 8, 0,[278,-314],'lr'],

  301:[ 0,-2,[-230],'LR'],
  302:[ 2, 0,[251,277],'lR'],
  303:[ 0, 1,[-255,-288],'lR'],
  304:[-9,-2,[],'LR',12,20],
  305:[ 2,-2,[245,-282,291],'LlrR'],
  306:[ 0, 2,[255,276,-320],'Lr'],
  307:[ 3,-1,[],'LlrRA',10,11],
  308:[ 0,-1,[286,-317],'lrR',17,18],
  309:[-3, 4,[236,-283],'Lr'],
  310:[ 0, 1,[-245],'lR'],
  311:[ 0,-1,[-246,263,-277,295,-307,323],'LRr'],
  312:[ 2,-2,[],'rR',13,14],
  313:[-1,-1,[238,269,296],'lrR'],
  314:[ 0,-1,[-251,278,-296,315,432,-455,472,-491],'rL',11,13],
  315:[-1, 0,[],'lL',12,18],
  316:[-1, 2,[-245,-268,-292],'rR'],
  317:[ 2,-2,[252,276,289,420,-442],'lLRr',11,18],
  318:[ 1,-2,[-251,268,-280,295,-303,325,-338],'lLR'],

  // Landmark holes beyond the championship rota.
  406:[10,-6,[-232,-248,-266],'lr'],
  407:[-10,-3,[],'LlXBrR',12,11],
  408:[-4, 4,[],'lrAC',12,12],
  417:[-3,-2,[],'XRB',11,17,-.74],
  418:[ 1,-2,[255,286,-419,-445],'lR'],
  516:[-1, 0,[259,-305],'Lr'],
  517:[-1, 0,[],'r',12,13],
  518:[ 0,-1,[276,312],'rB'],
  601:[0,0,[],'',18,17],
  614:[0,1,[-243,-268,-302,462],'lR'],
  617:[1,0,[],'l',17,10,.42],
  618:[1,0,[],'',18,17],
  711:[-6,-4,[],'lrAB',11,10],
  801:[-15,-4,[-277,314,355],'r'],
  817:[-19,-6,[289,-315],'lr'],
  818:[-28,-7,[328,485],'rL',19,17],
  903:[-10,-4,[],'LrR'],
  918:[-2,1,[284,-305],'Lr'],
  1003:[4,-1,[],'lr'],
  1004:[2,-2,[],'LR'],
  1017:[4,-1,[-226,254,279],'LlXrR',12,14],
  1216:[1,-3,[],'',15,14],
  1304:[-8,-4,[],'LrR'],
  1415:[-1,-1,[277,305],'Lr'],
  1416:[-1,0,[],'Llr'],
  1516:[-7,-2,[],'Ar',13,12],
  1601:[-15,-3,[-267],'LR'],
  1606:[2,-1,[],'Lr',17,17],
  1610:[-3,-2,[-240,261,-280],'lRr',9,17,-.72],
  1618:[11,1,[],''],
  1717:[0,-1,[],'BrL'],
  1818:[-3,-2,[272,299],'Lr'],
  2117:[-5,2,[-259,311],'lr'],
  2215:[-4,-1,[-270,301],'r'],
  2218:[-2,1,[226,251,278],'r'],
  2404:[12,-2,[-207,-218,-228,-353,-365,379],'lRC',15,11],
  2408:[-9,-3,[],'Lr',15,12],
  2415:[15,-3,[-254,278],'LlR'],
  2417:[5,-1,[],'XlLArRB',18,9],
  2507:[-7,-2,[],'lLA',13,16,.5],
  2517:[-4,-3,[181,195],'rRBA',12,18,-.4],
  2518:[6,-5,[-248,-269,294,321,-343,-382,427],'rL'],
  2608:[-5,-4,[],'LlXrR',8,13,-.12],
  2611:[1,2,[-255,-281],'l',14,17],
  2709:[-7,6,[-274,311],'LR',12,17],
  2718:[1,-2,[243,257,272,287,-302,419,-433,-455,478],'lRr'],
  2811:[-14,-1,[],'',12,18],
  2814:[-7,-5,[],'LlRr',11,13],
  2913:[7,-6,[-252,-267,301,449],'lR'],
  2918:[-6,-1,[249,-275,297],'rA'],
  3005:[-2,-2,[],'RBr',10,15],
  3016:[-2,-2,[],'Ll',12,16],
  3101:[-14,-4,[249,-294],'LR'],
  3112:[-3,-3,[-250,-267,281],'XLA'],
  3118:[11,-7,[240,256,-297],'lR'],
  3216:[0,-1,[-228,237,269,-283],'LR',11,16],
  3217:[1,-1,[],'XLR',17,10],
  3305:[-6,-2,[233,275,292],'rB'],
  3318:[-2,-3,[251,-293,419],'Rr'],
  3413:[-5,-3,[],'lRr',12,11],
  3415:[-6,2,[275,-317,446],'r',11,16],
  3501:[-20,-7,[294,-326,-439],'lr'],
  3502:[-24,-7,[-259,328],'rBA'],
  3503:[12,-2,[],'lR',17,12],
  3515:[-12,-7,[],'lBR'],
  3517:[-18,-9,[283,-325],'LA'],
  3518:[-12,-4,[235,256,-272],'Lr',12,15]
}

const abs=Math.abs, sqrt=Math.sqrt, sin=Math.sin, cos=Math.cos, min=Math.min, max=Math.max
const clamp=(x,lo,hi)=>min(hi,max(lo,x))
function smooth(t){const a=clamp(t,0,1);return a*a*(3-2*a)}
function rng(seed){return ()=> (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0)/4294967296}

function drivingRange(lane){
  const targets = [50,100,150,200,250,300,350].map(d=>({d,x:0,r:12}))
  function lie(x,d){
    if(d>455||d< -26||abs(x)>108)return 'ob'
    if(abs(x)<14&&abs(d)<6)return 'tee'
    if(!lane&&d>35&&d<365&&abs(x)<12&&x*x+(d-50*Math.round(d/50))**2<144)return 'green'
    return abs(x)<73&&d<401?'fairway':'rough'
  }
  return {ci:-1,hi:lane,targets,pin:{x:0,d:200},style:'parkland',name:'Driving Range',
    bounds:{left:-118,right:118,near:-36,far:465},center:()=>0,
    height:()=>0,lie,yards:400,par:0}
}

export function makeHole(ci,hi=0){
  if(ci===-1)return drivingRange(hi)
  const course=courses[ci], {style}=course, {yards,par,turn,name}=course.holes[hi]
  const id=ci*100+hi+1, random=rng((id+593)*1939)
  const links=style==='links', dunes=links||style==='heath'||ci===25, shore=style==='coast'
  const [rise= Math.round((random()-.56)*(style==='alpine'?23:style==='desert'?6:12)),
         crest=(random()-.67)*5, traps, guards, gx=12+random()*4, gd=12+random()*5,
         skew=(random()-.5)*.8]=plans[id]||[]
  const phase=random()*6.28
  // Normalize length along a smoothed dogleg instead of treating the measured
  // yardage as a straight line. The tee faces the first landing zone.
  const corner=par===3?0:clamp(235/yards,.3,.55)
  const meander=par===3?0:(random()-.5)*(par===5?26:14)
  const curve=t=>{
    const k=(t-corner)/(1-corner)
    const arc=k<-.18?0:k>.18?k:(k+.18)**2/.72
    return turn*arc + meander*sin(t*Math.PI)**2*sin(5*t+phase)
  }
  let length=yards
  for(let pass=0;pass<3;pass++){
    let l=0
    for(let i=0;i<64;i++)l+=Math.hypot(length/64,curve((i+1)/64)-curve(i/64))
    length+=yards-l
  }
  const pin={x:turn,d:length}, bounds={left:min(0,turn)-75,right:max(0,turn)+75,near:-36,far:Math.ceil(length+64)}
  // One-yard scanlines keep large terrain and minimap texture builds fast.
  const n=bounds.far+2, path=new Float64Array(n), grass=new Float64Array(n), ground=new Float64Array(n)
  const width=({1:20,205:34,301:17,309:16,601:38,618:38,818:35,1003:17,
    2611:15,2709:24,2811:17,3415:15,3502:24}[id]||
    (ci===6?28:ci===8?27:ci===1||ci===10?17:par===3?12:20))+random()*2
  for(let d=0;d<n;d++){
    const t=min(1,d/length)
    path[d]=curve(t)
    grass[d]=width+2.8*sin(d*.049+phase)+1.8*cos(d*.107)+1.1*sin(d*.21+phase)
    ground[d]=rise*smooth(t)+(crest+.7*sin(d*.037+phase))*sin(t*Math.PI)
  }
  function at(a,d){
    if(d<=0)return a[0]
    if(d>=n-1)return a[n-1]
    const i=d|0
    return a[i]+(a[i+1]-a[i])*(d-i)
  }
  const penultimate=Math.floor(length)
  const center=d=>d>=length?turn:d>penultimate?path[penultimate]+(turn-path[penultimate])*(d-penultimate)/(length-penultimate):at(path,d)
  const grX=turn+(random()-.5)*4, grD=length+(random()-.5)*6
  function greenDistance(x,d){
    const v=d-grD, u=(x-grX-skew*v)/gx, w=v/gd
    return u*u+w*w+.13*u*w*(w-u)+.038*sin(.36*x+.08*d)
  }
  const greenSlopeX=id===207?.019:id===211?-.015:(random()-.5)*.029
  const greenSlopeD=id===207?-.012:id===315?-.014:id===111?.021:(random()-.25)*.019
  const crossSlope=id===102?-.032:id===115||id===214?.027:(random()-.5)*.019
  const approach=par===3?min(34,length*.22):45+random()*38
  const bunkers=[]
  function trap(x,d,w,r,twist=0,depth=.62){
    bunkers.push({x,d,w,r,twist,depth})
  }
  const pot=links||ci===1||ci===25
  const stations=traps|| (par===3?[]:[
    (random()>.5?1:-1)*min(length*.65,228+random()*55),
    (random()>.5?1:-1)*min(length*.79,285+random()*33),
    ...(par===5?[length-105,131-length]:[])])
  for(const station of stations){
    const d=abs(station)*length/yards,side=Math.sign(station)
    trap(center(d)+side*(at(grass,d)-5+random()*9),d,
      (pot?3.8:5.6)+random()*3,(pot?5:8)+random()*6,(random()-.5)*.8,pot?.92:.54)
  }
  const angles={X:0,l:-.78,L:-1.45,A:-2.35,C:Math.PI,B:2.35,R:1.45,r:.78}
  for(const code of (guards??['lR','Lr','lrB','LAR','lXC','LR','ArR'][Math.floor(random()*7)])){
    const a=angles[code], v=-(gd+4)*cos(a)
    const x=grX+(gx+4)*sin(a)+skew*v
    const scale=id===407?.48:links?.83:1
    trap(x,grD+v, scale*((pot?4:5.5)+abs(cos(a))*2+random()),scale*((pot?4:5)+abs(sin(a))*2+random()),
      skew+.32*sin(2*a),id===307?1.15:pot?.8:.55)
    if(id===12&&code==='X')Object.assign(bunkers.at(-1),{w:7.5,r:3.5,d:length-12,twist:.08})
  }
  // Oakmont's parallel grassy ridges, Riviera's internal trap and Birkdale's ring.
  if(id===1003||id===1004){
    for(let i=0;i<13;i++){
      const d=218+i*8
      trap(center(d)-21,d,12,3.55,.25,.46)
    }
  }
  if(id===1606)trap(turn-7,length-3,3.8,4,.2,.35)
  if(ci===25){
    // The Straits scatter deep, irregular sand pockets through the dunes.
    for(let d=62;d<length-22;d+=18+random()*21){
      const side=random()<.5?1:-1
      trap(center(d)+side*(20+random()*19),d,3+random()*4,5+random()*8,random()-.5,.87)
    }
  }
  function sand(x,d,relief){
    let depth=0
    for(let i=0;i<bunkers.length;i++){
      const b=bunkers[i],v=d-b.d
      if(abs(v)>b.r*1.23)continue
      const u=(x-b.x-v*b.twist)/b.w
      if(abs(u)>1.22)continue
      let q=u*u+(v/b.r)**2+.13*sin(.71*x+.15*d)*cos(.61*d)
      if(id===307&&i===0&&q<.18)q=1.5
      if(!relief&&q<1)return 1
      if(q<1.4)depth=max(depth,b.depth*smooth((1.4-q)/1.1))
    }
    return depth
  }

  // Ponds use coordinates relative to pin. Creeks follow a meandering channel.
  // Distance to each bank is positive on land, in yards.
  const water=[]
  function pond(x,d,w,r){
    const ox=x+turn,od=d+length
    water.push({level:min(rise,at(ground,od))-1.35,edge:(x,d)=>
      (sqrt(((x-ox)/w)**2+((d-od)/r)**2)-1)*min(w,r)+1.24*sin(.21*d+.05*x)+.54*sin(.34*x)})
  }
  function creek(offset,r,tilt=0){
    const od=length+offset
    water.push({level:at(ground,od)-1.45, edge:(x,d)=>abs(d-od+tilt*(x-turn)+2*sin(.18*x)+2.7*sin(.089*x))-r})
  }
  function island(width,depth,bridge=2.4){
    water.push({level:rise-1.38, edge:(x,d)=>{
      const u=x-turn,v=d-length
      const land=(1-sqrt((u/width)**2+(v/depth)**2))*width+.5*sin(u*.59)
      // Keep the far bank inside the playable rectangle even on short islands.
      const bank=(sqrt(((u-2)/55)**2+((v+34)/77)**2)-1)*55+1.9*sin(.18*u+.09*v)
      return max(land,min(bridge-abs(u-.3*v),v),bank)
    }})
  }
  switch(id){
    case 11:pond(-42,-13,27,31);break
    case 12:creek(-26,4.5,-.1);break
    case 13:
      creek(-27,3.7,.27)
      water.push({level:rise-1.3,edge:(x,d)=>max(43-d,d-length+31,abs(x-center(d)+26+3.4*sin(d*.097))-3.6)})
      break
    case 15:pond(2,-46,69,25);pond(34,43,43,19);break
    case 16:pond(-30,-70,46,68);break
    case 110:pond(-39,-36,28,41);break
    case 117:pond(-48,-22,31,78);break
    case 206:pond(48,-83,25,32);break
    case 313:water.push({level:-1.7,edge:(x,d)=>max(67-d,d-length+68,abs(x-center(d)+32)-2.7)});break
    case 504:creek(-35,6);break
    case 502: case 507: case 518: case 1411: case 1418: case 2213:
      water.push({level:rise-1.5,edge:(x,d)=>max(40-d,d-length-23,x-center(d)+25+3.5*sin(.045*d))});break
    case 503: case 513: case 512: case 1417: case 1807: case 2201: case 2202: case 2216:pond(-49,-22,34,64);break
    case 511:case 516:case 1713:case 1809:case 2209:pond(47,-46,36,116);break
    case 517:island(17,18);break
    case 601:creek(-23,3.5);break
    case 618:creek(58-length,3.1);break
    case 714: case 717: case 1611: case 2303:case 2310:creek(-83,3);break
    case 918:pond(-5,-51,28,24);break
    case 1304:pond(1,-93,52,54);break
    case 1308:case 1412:case 1815:case 2104:pond(48,-14,32,46);break
    case 1315: case 1316:creek(-98,7,.23);break
    case 1415:case 2215:case 2218:island(22,25,6);break
    case 1705:case 1708:case 1717:pond(18,-88,72,64);break
    case 1818: case 2117:pond(9,-63,54,40);break
    case 2317:creek(-142,3.5,.3);creek(-42,3.8);break
    case 2318:creek(-203,3.5,-.25);creek(-49,3.7);break
    case 2408:pond(-4,-62,37,39);break
    case 2505:pond(-52,-65,36,61);pond(64,-222,49,98);break
    case 2518:creek(-73,5,.3);break
    case 2603:case 2616:creek(-108,2.7,-.12);break
    case 2905:case 2916:case 3208:case 3314:pond(18,-86,48,62);break
    case 2909:case 3107:case 3118:case 3202:case 3512:creek(-147,4,.29);break
    case 2913:water.push({level:-8,shelf:11,edge:(x,d)=>length+36-d+5*sin(.11*x)});break
    case 2918:island(21,23);break
    case 3112:creek(-37,3.4,.3);break
    case 3113:case 3203:case 3307:case 3318:case 3517:pond(-45,-48,33,57);break
    case 3205:case 3218:case 3304:case 3306:case 3313:case 3518:pond(51,-36,36,77);break
    case 3501:case 3505:case 3509:creek(-62,4.5,.11);break
    case 3508:case 3515:pond(-18,-63,38,40);break
  }
  let ocean
  const cliff=[404,405,406,407,408,409,410,417,418,903,904,914,1205,1216,1502,1503,1504,1514,1515,1516,1517,1518,
    2503,2504,2507,2508,2512,2513,2516,2517,2807,2811,2812,3005,3006,3007,3008,3015,3016,3017,3305,3407,3412,3413,3415,3416].includes(id)
  if(shore||ci===8||cliff){
    const side=([417,418,903,904,914,1502,1503,1504,1505,1514,2512,2513,2516,2517,2807,2811,2812,3005,3006,3007,3008,3305,3407,3412].includes(id)||ci===8)?-1:1
    const y=min(0,rise,crest)-(ci===17||ci===30||ci===33?2.5:ci===8?24:ci===34?19:8.5)
    ocean={side,y}
    water.push({level:y,shelf:cliff?8:18,edge:(x,d)=>{
      const shelf=cliff?(par===3||id===3415?27:34):ci===8?92:65
      let bank=shelf+4*sin(.072*d)+2*cos(.19*d)-side*(x-center(d))
      if(id===407||id===1516){
        const cove=length+27-d-.011*x*x-.14*x+1.2*sin(.28*x)+.76*cos(.35*x)
        bank=min(bank,cove)
      }
      if(id===408||id===1516||id===1216){
        const v=(d-length*(id===408?.76:.55))/(id===408?56:length*.31)
        bank-=46*max(0,1-v*v)
      }
      return bank
    }})
  }
  const obL=(id===118||id===113||id===3415)?34:65, obR=id===2611?27:(id===301||id===617)?35:65
  function lie(x,d){
    // Clip against the sea before checking the out-of-bounds line so that
    // the water can continue to the horizon without a bright strip of turf.
    if(ocean&&(abs(x-turn)>=43||abs(d-length)>=30)&&water[water.length-1].edge(x,d)<=0)return 'water'
    if(d< -24||d>length+50)return 'ob'
    if(abs(x)<6.4&&abs(d)<5.5)return 'tee'
    const dx=x-center(d), side=abs(dx)
    if(side>65||dx< -obL||dx>obR)return 'ob'
    let greenBank=false
    if(abs(x-turn)<43&&abs(d-length)<30){
      const g=greenDistance(x,d)
      if(id===1606&&sand(x,d,false))return 'sand'
      if(g<1)return 'green'
      if(g<1.24)return 'fringe'
      greenBank=g<2.06
    }
    if(!greenBank)for(let i=0;i<water.length;i++)if(water[i].edge(x,d)<=0)return 'water'
    if(sand(x,d,false))return 'sand'
    if(id===205&&d>202&&d<328&&side<5)return 'rough'
    if(d>length-2||d<approach-10)return 'rough'
    const radius=at(grass,d)*smooth((d-approach+10)/23)*(.32+.68*smooth((length-d)/34))
    return side<radius?'fairway':'rough'
  }

  function height(x,d){
    const apron=max(abs(x)-6.5,abs(d)-6)
    if(apron<=0)return 0
    const dx=x-center(d), v=d-length, u=x-turn, side=abs(dx)
    const rim=smooth((side-17)/31), emboss=sin(x*.095+d*.034+phase)*cos(.093*d)
    const dunesRise=ci===35?16:ci===28||ci===27?6:dunes?3.8:1.7
    let y=at(ground,d) - .76 + clamp(dx,-23,23)*crossSlope + .27*emboss
       + rim*(dunesRise*(.72+.49*sin(.078*d+.24*x)+.34*cos(.21*d-.06*x))+.64*emboss)
    if(id===3415)y-=17*smooth((-dx-20)/29)
    let k=0, bank=0
    if(abs(u)<46&&abs(v)<37){
      const g=greenDistance(x,d)
      bank=1-smooth((g-1.26)/.8)
      k=1-smooth((g-1.26)/2.25)
      const roll=.042*sin(.19*u+.13*v+phase)+.025*cos(.22*v-.13*u)
      const green=rise+greenSlopeX*u+greenSlopeD*v+roll+(ci===11?.42-.062*g:0)
      y+=k*(green-y)
    }
    if(k<1||id===1606)y-=sand(x,d,true)*(id===1606?1:1-k)
    for(let i=0;i<water.length;i++){
      const w=water[i]
      const width=w.shelf||4
      const b=max(w.edge(x,d),width*bank)
      if(b<=0)return w.level
      if(b<width)y+=(w.level-y)*smooth(1-b/width)
    }
    return y*smooth(apron/9)
  }
  return {ci,hi,name,style,par,yards,pin,green:{x:grX,d:grD},center,height,lie,bounds,targets:[],ocean}
}

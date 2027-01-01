/* Real rows of KemerBet's public Daily list, as read on 2 January 2027 at 00:01. Player numbers were already hidden there. */
const RAW = [
  ["36****836","JetX",176498.43,"05:47"],["36****836","JetX",173627.99,"05:45"],["36****055","JetX",128353,"14:45"],["36****055","JetX",127000,"14:45"],
  ["36****230","Aviator",112480,"22:41"],["36****230","Aviator",112480,"22:35"],["32****773","Aviator",113400,"07:13"],["32****173","Aviator",110640,"00:18"],
  ["32****173","Aviator",104360,"02:03"],["36****099","JetX",94520,"00:19"],["33****866","JetX",85970,"22:38"],["32****773","Aviator",83400,"07:09"],
  ["36****099","JetX",80000,"00:19"],["33****866","JetX",76630,"22:42"],["33****866","JetX",70542,"22:28"],["32****920","Bingo Star",67344,"21:09"],
  ["36****230","Aviator",63960,"22:22"],["36****402","JetX",62748.75,"22:42"],["36****571","Bingo Star",62500,"23:47"],["33****866","JetX",62400,"22:42"]
];
const GAMES = {
  "JetX":       { pic: "i/jetx.webp",    a: "#4a1fd6", b: "#1c0a66", c: "#ffd23a", art: "jet" },
  "Aviator":    { pic: "i/aviator.webp", a: "#d3122f", b: "#5c0313", c: "#ffe3c2", art: "plane" },
  "Bingo Star": { pic: "i/bingo.webp",   a: "#c3219b", b: "#54106f", c: "#ffdf4d", art: "balls" }
};
/* The Monthly list, read at the same time. Its rows were all from December. */
const MONTH = [
  ["35****631","Bingo Star",664800,"Dec 29"],["35****631","Bingo Star",606000,"Dec 29"],["32****863","Chicken Crash",600000,"Dec 4"],["32****863","Chicken Crash",600000,"Dec 4"],
  ["35****246","Aviator",400000,"Dec 21"],["33****353","Aviator",400000,"Dec 9"],["33****353","Aviator",400000,"Dec 15"],["32****173","Aviator",400000,"Dec 6"],["32****173","Aviator",400000,"Dec 6"],
  ["31****956","Aviator",400000,"Dec 6"],["31****956","Aviator",400000,"Dec 6"],["35****439","Aviator",350720,"Dec 30"],["35****439","Aviator",325440,"Dec 30"],["35****338","JetX",308260,"Dec 12"],
  ["29****166","JetX",277600,"Dec 14"],["36****880","Bingo Star",262566,"Dec 29"],["35****338","JetX",258500,"Dec 12"],["31****364","JetX",234052,"Dec 29"],["32****773","Aviator",214920,"Dec 25"],["29****166","JetX",211300,"Dec 14"]
];
GAMES["Chicken Crash"] = { pic: "i/chicken.webp", a: "#e2581a", b: "#5a1500", c: "#ffe27a", art: "cup" };

console.log(
  JSON.stringify(
    require("../data/weather.cjs").measure(
      require("../data/nights.json").filter((r) => r.night > 90),
      require("../data/model.json"),
    ),
    null,
    2,
  ),
);

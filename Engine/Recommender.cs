namespace NakolEh;
public record Ingredient(string Id, string Ar, string En);
public record Meal(string Id, string Ar, string En, string Cuisine, string Group, string[] Slots, string[] Ingredients, int Minutes, int Cost);
public record Catalog(List<Ingredient> Ingredients, List<Meal> Meals);
public record Entry(string Date, string Slot, string MealId);
public record Profile
{
    public string Name { get; init; } = "";
    public int Size { get; init; } = 4;
    public string[] Cuisines { get; init; } = [];
    public string[] Favorites { get; init; } = [];
    public string[] Blocked { get; init; } = [];
    public string[] Avoid { get; init; } = [];
    public Dictionary<string, double> Targets { get; init; } = new();
    public Dictionary<string, double> MealTargets { get; init; } = new();
    public Dictionary<string, string> Pantry { get; init; } = new();
    public List<Entry> History { get; init; } = [];
    public bool AllowShopping { get; init; } = true;
    public int MaxMinutes { get; init; } = 90;
    public int Budget { get; init; } = 3;
}
public record Request(Profile Profile, string Date, string Slot, string[]? Excluded = null)
{
    public bool Valid() => Profile is not null && DateOnly.TryParseExact(Date, "yyyy-MM-dd", out var d) && d.Year is >= 2000 and <= 2090 && (Slot is "breakfast" or "lunch" or "dinner") && Profile.History is not null && Profile.Pantry is not null && Profile.Targets is not null && Profile.MealTargets is not null && Profile.Favorites is not null && Profile.Blocked is not null && Profile.Avoid is not null && Profile.Cuisines is not null;
}
public record Suggestion(Meal Meal, double Score, string[] Missing, string[] Unknown, int? DaysSince, string[] Reasons);
public record PlanDay(string Date, Suggestion? Suggestion, bool Logged);
public sealed class Recommender(IEnumerable<Meal> source)
{
    private readonly Meal[] meals = source.ToArray();
    public List<Suggestion> Rank(Request request)
    {
        var p = request.Profile; var day = DateOnly.ParseExact(request.Date, "yyyy-MM-dd");
        var byId = meals.ToDictionary(m => m.Id);
        var past = p.History.Where(h => h is not null && DateOnly.TryParseExact(h.Date, "yyyy-MM-dd", out var d) && (d < day || (d == day && SlotOrder(h.Slot) < SlotOrder(request.Slot))) && h.MealId is not null && byId.ContainsKey(h.MealId)).Select(h => (h, d: DateOnly.ParseExact(h.Date, "yyyy-MM-dd"))).ToList();
        var output = new List<Suggestion>();
        foreach (var m in meals)
        {
            if (!m.Slots.Contains(request.Slot) || p.Blocked.Contains(m.Id) || (request.Excluded ?? []).Contains(m.Id) || m.Ingredients.Any(p.Avoid.Contains) || m.Minutes > p.MaxMinutes || m.Cost > p.Budget) continue;
            var groupTarget = p.Targets.GetValueOrDefault(m.Group, -1);
            var mealTarget = p.MealTargets.GetValueOrDefault(m.Id, -1);
            if (groupTarget == 0 || mealTarget == 0) continue;
            string State(string i) => p.Pantry.GetValueOrDefault(i, "unknown");
            if (m.Ingredients.Any(i => State(i) == "unavailable")) continue;
            var missing = m.Ingredients.Where(i => State(i) == "shop").ToArray();
            var unknown = m.Ingredients.Where(i => State(i) != "home" && State(i) != "shop").ToArray();
            if (!p.AllowShopping && (missing.Length > 0 || unknown.Length > 0)) continue;
            var last = past.Where(x => x.h.MealId == m.Id).Select(x => (int?)(day.DayNumber - x.d.DayNumber)).Min();
            var groupDays = past.Where(x => byId[x.h.MealId].Group == m.Group).Select(x => day.DayNumber - x.d.DayNumber).ToArray();
            var mealDays = past.Where(x => x.h.MealId == m.Id).Select(x => day.DayNumber - x.d.DayNumber).ToArray();
            var reasons = new List<string>();
            var score = 30.0 * (m.Ingredients.Length - missing.Length - 0.65 * unknown.Length) / Math.Max(1, m.Ingredients.Length);
            if (missing.Length == 0 && unknown.Length == 0) reasons.Add("home");
            if (p.Favorites.Contains(m.Id)) { score += 20; reasons.Add("favorite"); }
            if (p.Cuisines.Contains(m.Cuisine)) score += 8;
            score += last is null ? 16 : 16 * Math.Clamp(last.Value / 14.0, 0, 1);
            if (last is >= 14) reasons.Add("variety");
            if (last is <= 1) score -= 32;
            var g = Frequency(groupTarget, groupDays); var f = Frequency(mealTarget, mealDays);
            score += g + f;
            if (g > 8 || f > 8) reasons.Add("due");
            score += 5 * (1 - Math.Min(m.Minutes, 90) / 90.0) + (3 - m.Cost);
            output.Add(new(m, Math.Round(score, 3), missing, unknown, last, reasons.ToArray()));
        }
        return output.OrderByDescending(x => x.Score).ThenBy(x => x.Meal.Id, StringComparer.Ordinal).ToList();
    }
    private static int SlotOrder(string s) => s switch { "breakfast" => 0, "lunch" => 1, "dinner" => 2, _ => 3 };
    private static double Frequency(double target, int[] days)
    {
        if (target <= 0 || !double.IsFinite(target)) return 0;
        // Targets are occasions per week. Slow habits use a longer rolling window.
        var window = Math.Clamp((int)Math.Ceiling(7 / Math.Max(target, 0.01)), 7, 56);
        var expected = target * window / 7;
        var count = days.Count(d => d < window);
        return 22 * Math.Clamp((expected - count) / Math.Max(expected, 1), -1, 1);
    }
    public List<PlanDay> Plan(Request request)
    {
        var history = request.Profile.History.ToList(); var start = DateOnly.ParseExact(request.Date, "yyyy-MM-dd");
        var result = new List<PlanDay>(); var used = new HashSet<string>(request.Excluded ?? []);
        for (int i = 0; i < 7; i++)
        {
            var date = start.AddDays(i).ToString("yyyy-MM-dd");
            var logged = history.LastOrDefault(h => h is not null && h.Date == date && h.Slot == request.Slot);
            if (logged is not null)
            {
                var meal = meals.FirstOrDefault(m => m.Id == logged.MealId);
                if (meal is not null) used.Add(meal.Id);
                result.Add(new(date, meal is null ? null : new(meal, 0, [], [], null, []), true)); continue;
            }
            var req = request with { Date = date, Profile = request.Profile with { History = history }, Excluded = used.ToArray() };
            var best = Rank(req).FirstOrDefault();
            result.Add(new(date, best, false));
            if (best is not null) { history.Add(new(date, request.Slot, best.Meal.Id)); used.Add(best.Meal.Id); }
        }
        return result;
    }
}

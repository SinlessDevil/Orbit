using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace Lab
{
    /// <summary>
    /// Short Russian tags guessed from an effect's name and folders
    /// ("Fire/CFXR Fireball" → огонь, огненный шар). A word ending in * matches
    /// by its beginning, any other word only whole (an English plural "s" is fine).
    /// The person can change them in Orbit; a re-run keeps their edits.
    /// </summary>
    public static class LabTags
    {
        static readonly (string word, string tag)[] Words =
        {
            ("fire", "огонь"), ("flame*", "огонь"), ("burn*", "огонь"), ("blaz*", "огонь"), ("candle", "свеча"),
            ("fireball*", "огненный шар"), ("fireball*", "огонь"), ("explo*", "взрыв"), ("blast", "взрыв"), ("bomb", "взрыв"),
            ("nuke", "взрыв"), ("firework*", "фейерверк"), ("electr*", "электричество"), ("lightning*", "молния"),
            ("thunder*", "молния"), ("spark*", "искры"), ("hit", "удар"), ("impact*", "удар"), ("slash*", "удар"),
            ("punch*", "удар"), ("magic*", "магия"), ("spell*", "магия"), ("arcane", "магия"), ("smoke*", "дым"),
            ("smould*", "дым"), ("mist", "туман"), ("fog", "туман"), ("cloud*", "облака"), ("dust", "пыль"),
            ("ice", "лёд"), ("frost*", "лёд"), ("freez*", "лёд"), ("snow*", "снег"), ("water", "вода"),
            ("liquid*", "жидкость"), ("splash*", "брызги"), ("bubble*", "пузыри"), ("blood*", "кровь"),
            ("heal*", "лечение"), ("health", "лечение"), ("light", "свет"), ("glow*", "свечение"),
            ("shine*", "блеск"), ("sparkle*", "блеск"), ("star", "звёзды"), ("ray", "лучи"), ("beam", "луч"),
            ("laser*", "лазер"), ("poison*", "яд"), ("venom*", "яд"), ("toxic", "яд"), ("acid", "кислота"),
            ("radioactiv*", "радиация"), ("pickup*", "подбор"), ("coin*", "монеты"), ("money", "деньги"),
            ("diamond*", "кристаллы"), ("gem", "кристаллы"), ("crystal*", "кристаллы"), ("text*", "текст"),
            ("nature", "природа"), ("leaf", "листья"), ("leaves", "листья"), ("flower*", "цветы"),
            ("butterfl*", "бабочки"), ("firefl*", "светлячки"), ("eerie", "жуть"), ("ghost*", "призрак"),
            ("skull*", "череп"), ("aura*", "аура"), ("portal*", "портал"), ("teleport*", "телепорт"),
            ("shield*", "щит"), ("trail*", "шлейф"), ("muzzle*", "выстрел"), ("shot", "выстрел"),
            ("bullet*", "пуля"), ("projectile*", "снаряд"), ("missile*", "снаряд"), ("arrow*", "стрела"),
            ("comet*", "комета"), ("meteor*", "метеор"), ("confetti*", "конфетти"), ("upgrade*", "улучшение"),
            ("level", "уровень"), ("bonus*", "бонус"), ("area", "зона"), ("ring", "кольцо"), ("circle*", "круг"),
            ("wave", "волна"), ("shockwave*", "волна"), ("wind", "ветер"), ("tornado*", "вихрь"),
            ("rain", "дождь"), ("puddle*", "лужа"), ("lava", "лава"), ("chimney*", "труба"), ("plasma*", "плазма"),
            ("heart*", "сердца"), ("love", "сердца"), ("romantic", "сердца"), ("halloween", "хэллоуин"),
            ("rock*", "камни"), ("debris", "обломки"), ("ground", "земля"), ("sword*", "меч"),
            ("energy", "энергия"), ("charge*", "заряд"), ("buff*", "бафф"), ("flash*", "вспышка"),
            ("ambient", "атмосфера"), ("eletric*", "электричество"),
        };

        static readonly Regex Split = new("[^A-Za-z]+|(?<=[a-z])(?=[A-Z])");

        /// <summary>Tags for a prefab path (its name and folders).</summary>
        public static List<string> Guess(string prefabPath, bool ui)
        {
            // Only the folders below the pack's Prefabs folder speak about the effect;
            // the pack's own folder name ("Unique_Projectiles") would tag everything.
            var at = prefabPath.LastIndexOf("prefabs/", StringComparison.OrdinalIgnoreCase);
            var relevant = at >= 0
                ? prefabPath.Substring(at + "prefabs/".Length)
                : string.Join("/", prefabPath.Split('/').Reverse().Take(2));
            var words = Split.Split(relevant).Where(w => w.Length > 1)
                .Select(w => w.ToLowerInvariant()).Distinct().ToList();
            var tags = new List<string>();
            foreach (var (word, tag) in Words)
            {
                var prefix = word.EndsWith("*");
                var stem = prefix ? word.TrimEnd('*') : word;
                var hit = words.Any(w => prefix ? w.StartsWith(stem, StringComparison.Ordinal)
                                                : w == stem || w == stem + "s" || w == stem + "es");
                if (hit && !tags.Contains(tag)) tags.Add(tag);
            }
            if (ui && !tags.Contains("UI")) tags.Add("UI");
            return tags.Take(12).ToList();
        }
    }
}

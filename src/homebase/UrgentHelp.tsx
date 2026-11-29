/**
 * A short way to the guides that cannot wait (SVTOB-94). Each line names the trouble in
 * the words someone would use, and opens the step-by-step guide for it.
 */
export const URGENT: readonly { trouble: string; book: string }[] = [
  { trouble: "Someone is bleeding or wounded", book: "f10_wound_care_build" },
  { trouble: "A bone may be broken", book: "f10_fractures_and_immobilisation_build" },
  { trouble: "Someone is cold or needs first aid", book: "f01_warmth_and_first_aid_build" },
  { trouble: "Diarrhoea or dehydration", book: "f10_oral_rehydration_build" },
  { trouble: "A wound looks infected", book: "f10_infection_warning_signs_build" },
  { trouble: "A birth is coming", book: "f10_childbirth_and_infant_care_build" },
  { trouble: "The water may be unsafe", book: "f04_water_disinfection_build" },
  { trouble: "We have no water", book: "f01_water_build" },
  { trouble: "We need shelter tonight", book: "f01_shelter_build" },
  { trouble: "We need fire", book: "f03_fire_build" },
  { trouble: "Is this food safe?", book: "f05_food_hazards_build" },
];

export function UrgentHelp({ onOpen }: { onOpen: (place: string) => void }) {
  return (
    <details className="card urgent">
      <summary className="urgent__title">Urgent help</summary>
      <p className="card__empty">
        If emergency services or a trained person can be reached, get them first. These guides have
        not been checked by experts.
      </p>
      <ul className="urgent__list">
        {URGENT.map((item) => (
          <li key={item.book}>
            <button
              type="button"
              className="urgent__item"
              onClick={() => onOpen("book:" + item.book)}
            >
              {item.trouble}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

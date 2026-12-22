// Names from the demo data. They are stored in English and shown in the chosen
// language. Names that people add themselves are always shown as typed.
export const polishNames: Record<string, string> = {
  "Human Anatomy": "Anatomia człowieka",
  Biochemistry: "Biochemia",
  "Medical Physiology": "Fizjologia",
  "Internal Medicine": "Choroby wewnętrzne",
  "Medical Ethics": "Etyka lekarska",
  Histology: "Histologia",
  "Biomedical Center": "Centrum Biomedyczne",
  "Hospital A": "Szpital A",
  "Hospital B": "Szpital B",
  Library: "Biblioteka",
  "Invasive Medicine Centre": "Centrum Medycyny Inwazyjnej",
  "Non-Invasive Medicine Centre": "Centrum Medycyny Nieinwazyjnej",
  "Main Library": "Biblioteka Główna GUMed",
  "Dr. Marek Nowak": "dr Marek Nowak",
  "Dr. Julia Lis": "dr Julia Lis",
  "Prof. Adam Kowal": "prof. Adam Kowal",
  "Medicine PL": "Lekarski PL",
  "Medicine EN": "Lekarski EN",
  "Faculty of Medicine": "Wydział Lekarski",
  "Room maintenance": "Prace techniczne w sali",
  "Change undone": "Cofnięto zmianę",
  "Staff meeting": "Zebranie pracowników",
  "Larger room needed": "Potrzebna większa sala",
  "Extra class": "Zajęcia dodatkowe",
  "Timetable arranged": "Układanie planu",
  "Lecturer unavailable": "Prowadzący niedostępny",
};
for (let year = 1; year <= 6; year++)
  for (const track of ["PL", "EN"])
    polishNames[`Medicine ${year} ${track}`] = `Lekarski ${year} ${track}`;

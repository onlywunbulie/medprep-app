import type { SeedPhase } from "../types";

/**
 * 500-600 level, ending in the Final MB. 500L takes O&G, Paediatrics,
 * Community Medicine and Psychiatry; 600L Internal Medicine and Surgery
 * (owner, 2026-11-11). Subjects: Internal Medicine, Surgery,
 * Obstetrics & Gynaecology, Paediatrics, Community Medicine and Psychiatry.
 *
 * This is the deepest phase in the seed by design — it is what she is sitting
 * next. Topic selection is weighted towards the Nigerian disease burden
 * (malaria, tuberculosis, HIV, sickle cell disease, obstetric haemorrhage,
 * malnutrition), which is what actually appears in Final MB papers, long cases
 * and viva questions.
 */
export const clinical: SeedPhase = {
  slug: "clinical",
  name: "Clinical Sciences",
  exam: "final_mb",
  levels: [500, 600],
  description:
    "The Final MB subjects — examined by written papers, OSCE, long and short cases, and viva voce.",
  courses: [
    {
      slug: "medicine",
      levels: [600],
      name: "Internal Medicine",
      shortName: "Medicine",
      description:
        "The largest Final MB subject. Long cases are drawn overwhelmingly from cardiology, respiratory, neurology and endocrinology.",
      topics: [
        {
          slug: "clinical-method",
          name: "History Taking and Physical Examination",
          description:
            "The backbone of the long case — marks are lost on method far more often than on knowledge.",
          objectives: [
            "Take a complete and systematic medical history including drug, family and social history",
            "Perform and present a full physical examination of each system in the conventional order",
            "Elicit and interpret the cardinal physical signs of each system",
            "Present a case coherently to an examiner with a summary, differential diagnosis and management plan",
            "Formulate a problem list and justify a plan of investigation",
          ],
        },
        {
          slug: "hypertension",
          name: "Systemic Hypertension",
          objectives: [
            "Define and classify hypertension using current guideline thresholds",
            "Describe the pathophysiology of essential hypertension and list the causes of secondary hypertension",
            "Describe the assessment of target organ damage and total cardiovascular risk",
            "Justify a stepwise antihypertensive regimen appropriate to a Nigerian patient",
            "Recognise and manage hypertensive emergency and urgency",
          ],
        },
        {
          slug: "heart-failure",
          name: "Heart Failure",
          objectives: [
            "Classify heart failure by ejection fraction and by NYHA functional class",
            "Describe the pathophysiology and compensatory mechanisms of heart failure",
            "State the common causes of heart failure in Nigeria, including hypertensive heart disease and peripartum cardiomyopathy",
            "Elicit and interpret the clinical signs of left and right heart failure",
            "Outline evidence-based pharmacological and non-pharmacological management",
          ],
        },
        {
          slug: "ischaemic-heart-disease",
          name: "Ischaemic Heart Disease",
          objectives: [
            "Describe the pathogenesis of atherosclerosis and the acute coronary syndromes",
            "Differentiate stable angina, unstable angina, NSTEMI and STEMI clinically and on ECG",
            "Interpret an ECG for ischaemia, injury and infarction and localise the territory",
            "Outline the immediate and long-term management of acute coronary syndrome",
            "Describe the recognition and management of the complications of myocardial infarction",
          ],
        },
        {
          slug: "rheumatic-heart-disease",
          name: "Rheumatic Fever and Rheumatic Heart Disease",
          objectives: [
            "Apply the revised Jones criteria to diagnose acute rheumatic fever",
            "Describe the pathogenesis of rheumatic valvular damage",
            "Elicit and interpret the murmurs of mitral stenosis, mitral regurgitation and aortic valve disease",
            "Outline treatment and the rationale for secondary prophylaxis",
          ],
        },
        {
          slug: "pneumonia",
          name: "Pneumonia and Lower Respiratory Infection",
          objectives: [
            "Classify pneumonia by setting and by causative organism",
            "Assess severity using a validated score and decide on the site of care",
            "Justify empirical antibiotic choice and describe de-escalation",
            "Recognise and manage the complications, including empyema and lung abscess",
          ],
        },
        {
          slug: "tuberculosis",
          name: "Pulmonary Tuberculosis",
          description:
            "Nigeria carries one of the highest TB burdens globally — expect it in the long case and the viva.",
          objectives: [
            "Describe the pathogenesis and natural history of tuberculous infection",
            "Recognise the clinical and radiological features of pulmonary and extrapulmonary tuberculosis",
            "Describe diagnosis by GeneXpert, smear microscopy and culture",
            "State the national treatment regimens and the adverse effects of each drug",
            "Explain directly observed therapy, drug resistance and TB/HIV co-management",
          ],
        },
        {
          slug: "asthma-copd",
          name: "Asthma and Chronic Obstructive Pulmonary Disease",
          objectives: [
            "Distinguish asthma from COPD clinically and on spirometry",
            "Describe the pathophysiology and common triggers of each",
            "Assess and manage acute severe asthma including the criteria for life-threatening attack",
            "Outline stepwise chronic management and inhaler technique education",
          ],
        },
        {
          slug: "peptic-ulcer-disease",
          name: "Peptic Ulcer Disease and Dyspepsia",
          objectives: [
            "Describe the role of Helicobacter pylori and NSAIDs in ulcer pathogenesis",
            "Distinguish gastric from duodenal ulcer clinically",
            "Describe the investigation of dyspepsia and the alarm features requiring endoscopy",
            "Outline eradication therapy and the management of complications",
          ],
        },
        {
          slug: "liver-disease",
          name: "Chronic Liver Disease and Cirrhosis",
          objectives: [
            "State the causes of chronic liver disease in Nigeria, particularly hepatitis B and aflatoxin exposure",
            "Elicit the peripheral stigmata of chronic liver disease",
            "Describe the pathophysiology and management of ascites, encephalopathy and variceal bleeding",
            "Apply the Child-Pugh classification and describe the surveillance for hepatocellular carcinoma",
          ],
        },
        {
          slug: "acute-kidney-injury",
          name: "Acute Kidney Injury",
          objectives: [
            "Define and stage acute kidney injury",
            "Classify causes into pre-renal, intrinsic renal and post-renal and distinguish them clinically",
            "Describe the management of AKI including fluid balance and the indications for dialysis",
            "Recognise and manage the life-threatening complications, particularly hyperkalaemia",
          ],
        },
        {
          slug: "chronic-kidney-disease",
          name: "Chronic Kidney Disease",
          objectives: [
            "Define and stage chronic kidney disease by estimated GFR and albuminuria",
            "State the leading causes of CKD in Nigeria, including hypertension, diabetes and chronic glomerulonephritis",
            "Describe the systemic complications of CKD and their management",
            "Outline renal replacement therapy options and the barriers to access in Nigeria",
          ],
        },
        {
          slug: "nephrotic-syndrome",
          name: "Nephrotic and Nephritic Syndromes",
          objectives: [
            "Define nephrotic syndrome and distinguish it from the nephritic syndrome",
            "Describe the histological patterns underlying each and their typical age distribution",
            "Investigate proteinuria and haematuria systematically",
            "Outline the management of nephrotic syndrome and its complications",
          ],
        },
        {
          slug: "diabetes-mellitus",
          name: "Diabetes Mellitus",
          objectives: [
            "Classify diabetes and describe the pathophysiology of type 1 and type 2",
            "State the diagnostic criteria using fasting glucose, oral glucose tolerance test and HbA1c",
            "Describe the recognition and emergency management of diabetic ketoacidosis and hyperosmolar hyperglycaemic state",
            "Describe screening for and management of the microvascular and macrovascular complications",
            "Formulate a glycaemic control plan including lifestyle, oral agents and insulin",
          ],
        },
        {
          slug: "thyroid-disease",
          name: "Thyroid Disorders",
          objectives: [
            "Interpret thyroid function tests and localise the level of the abnormality",
            "Describe the causes, clinical features and management of hyperthyroidism and hypothyroidism",
            "Recognise and manage thyroid storm and myxoedema coma",
            "Assess a goitre clinically and outline the investigation of a thyroid nodule",
          ],
        },
        {
          slug: "stroke",
          name: "Cerebrovascular Disease",
          objectives: [
            "Distinguish ischaemic from haemorrhagic stroke clinically and on imaging",
            "Localise a lesion from the neurological deficit and relate it to arterial territory",
            "Describe acute stroke management and the role of thrombolysis where available",
            "Outline secondary prevention and the principles of rehabilitation",
          ],
        },
        {
          slug: "seizure-disorders",
          name: "Epilepsy and Seizure Disorders",
          objectives: [
            "Classify seizures and epilepsy syndromes",
            "Take a seizure history that distinguishes epilepsy from syncope and pseudoseizure",
            "Describe the management of status epilepticus",
            "Select antiepileptic therapy by seizure type and counsel on adherence, driving and pregnancy",
          ],
        },
        {
          slug: "meningitis",
          name: "Meningitis and CNS Infection",
          objectives: [
            "Recognise the clinical features of meningitis and elicit the meningeal signs",
            "Describe the technique, indications and contraindications of lumbar puncture",
            "Interpret cerebrospinal fluid findings to distinguish bacterial, viral, tuberculous and cryptococcal meningitis",
            "Outline empirical management and describe epidemic meningitis in the Nigerian meningitis belt",
          ],
        },
        {
          slug: "malaria",
          name: "Malaria",
          description:
            "The single most common clinical problem she will meet; expect it in every examination.",
          objectives: [
            "Describe the pathophysiology of Plasmodium falciparum infection",
            "Distinguish uncomplicated from severe malaria using WHO criteria",
            "Describe diagnosis by microscopy and rapid diagnostic test and the limitations of each",
            "State the national treatment guidelines for uncomplicated and severe malaria",
            "Outline malaria prevention in pregnancy and in childhood",
          ],
        },
        {
          slug: "hiv-aids",
          name: "HIV/AIDS",
          objectives: [
            "Describe HIV transmission, pathogenesis and natural history",
            "Describe the national testing algorithm and the principles of pre- and post-test counselling",
            "Stage HIV disease clinically and immunologically",
            "Describe first-line antiretroviral regimens, adherence and monitoring",
            "Recognise and manage the major opportunistic infections and immune reconstitution syndrome",
          ],
        },
        {
          slug: "enteric-fever",
          name: "Typhoid and Enteric Fever",
          objectives: [
            "Describe the pathogenesis and clinical course of typhoid fever week by week",
            "Critically appraise the Widal test and describe definitive diagnosis by culture",
            "Recognise and manage intestinal perforation and haemorrhage",
            "State current antibiotic choice in the context of Nigerian resistance patterns",
          ],
        },
        {
          slug: "viral-haemorrhagic-fever",
          name: "Lassa Fever and Viral Haemorrhagic Fevers",
          objectives: [
            "Describe the epidemiology and transmission of Lassa fever in Nigeria",
            "Recognise the clinical features and state the case definition",
            "Describe infection prevention and control measures and safe specimen handling",
            "Outline management with ribavirin and supportive care, and the notification requirements",
          ],
        },
        {
          slug: "sickle-cell-clinical",
          name: "Clinical Sickle Cell Disease",
          objectives: [
            "Describe the clinical presentation of sickle cell disease across the lifespan",
            "Recognise and manage vaso-occlusive, sequestration, aplastic and haemolytic crises",
            "Describe the chronic complications affecting bone, kidney, eye, lung and brain",
            "Outline comprehensive care including prophylaxis, hydroxyurea and transfusion policy",
          ],
        },
      ],
    },
    {
      slug: "surgery",
      levels: [600],
      name: "Surgery",
      description:
        "Examined by written papers, OSCE stations and short cases. Trauma and the acute abdomen dominate.",
      topics: [
        {
          slug: "surgical-principles",
          name: "Principles of Surgery",
          objectives: [
            "Describe the phases of wound healing and the factors that impair it",
            "Describe surgical site infection, its prevention and its management",
            "Explain the principles of asepsis, sterilisation and theatre discipline",
            "Describe preoperative assessment, risk stratification and informed consent",
            "Outline postoperative care and recognise the common postoperative complications",
          ],
        },
        {
          slug: "fluids-nutrition",
          name: "Fluid, Electrolyte and Nutritional Support",
          objectives: [
            "Calculate maintenance and replacement fluid requirements in a surgical patient",
            "Recognise and correct the electrolyte disturbances common after surgery",
            "Assess nutritional status and state the indications for enteral and parenteral feeding",
          ],
        },
        {
          slug: "shock-resuscitation",
          name: "Shock and Resuscitation",
          objectives: [
            "Classify shock by mechanism and recognise each type clinically",
            "Grade haemorrhagic shock and describe resuscitation targets",
            "Describe the pathophysiology and management of septic shock",
            "Explain the systemic inflammatory response and multi-organ dysfunction",
          ],
        },
        {
          slug: "trauma",
          name: "Trauma and the Injured Patient",
          objectives: [
            "Apply a structured primary and secondary survey to a trauma patient",
            "Recognise and manage immediately life-threatening chest injuries",
            "Assess and manage head injury including the Glasgow Coma Scale and raised intracranial pressure",
            "Describe the assessment and management of abdominal and pelvic trauma",
            "Outline the principles of damage control surgery and triage in a mass casualty setting",
          ],
        },
        {
          slug: "acute-abdomen",
          name: "The Acute Abdomen",
          objectives: [
            "Generate a differential diagnosis for acute abdominal pain by site and character",
            "Diagnose and manage acute appendicitis, including atypical presentations",
            "Recognise intestinal obstruction, determine its level and describe its management",
            "Recognise perforated viscus and peritonitis and describe operative management",
            "Describe the causes and management of gastrointestinal bleeding",
          ],
        },
        {
          slug: "hernias",
          name: "Hernias",
          objectives: [
            "Define a hernia and describe its anatomical components",
            "Distinguish inguinal, femoral, umbilical, incisional and other hernias clinically",
            "Recognise the complications of obstruction and strangulation",
            "Describe the principles of open and laparoscopic repair",
          ],
        },
        {
          slug: "urology",
          name: "Urology",
          objectives: [
            "Describe the presentation, assessment and management of benign prostatic hyperplasia",
            "Describe the causes and management of acute urinary retention",
            "Describe urethral stricture disease, a common consequence of untreated urethritis in Nigeria",
            "Outline the management of urolithiasis and of haematuria",
            "Describe the presentation and management of prostate and bladder cancer",
          ],
        },
        {
          slug: "orthopaedics",
          name: "Orthopaedics and Trauma Surgery",
          objectives: [
            "Describe fracture classification, healing and the principles of reduction, immobilisation and rehabilitation",
            "Recognise and manage the complications of fractures, particularly compartment syndrome",
            "Describe acute and chronic osteomyelitis and septic arthritis",
            "Outline the management of common dislocations and soft tissue injuries",
            "Describe the presentation of bone tumours and the hazards of traditional bone setting",
          ],
        },
        {
          slug: "breast-disease",
          name: "Breast Disease",
          objectives: [
            "Assess a breast lump by triple assessment",
            "Distinguish the common benign breast conditions from carcinoma",
            "Describe the presentation, staging and multimodal management of breast cancer",
            "Explain why Nigerian patients commonly present late and how this affects outcome",
          ],
        },
        {
          slug: "burns",
          name: "Burns",
          objectives: [
            "Estimate burn surface area and depth",
            "Calculate and deliver fluid resuscitation using a recognised formula",
            "Describe wound care, infection control and nutritional support in burns",
            "Recognise inhalational injury and describe the management of burn complications and contractures",
          ],
        },
        {
          slug: "paediatric-surgery",
          name: "Paediatric Surgery",
          objectives: [
            "Recognise and manage the common neonatal surgical emergencies",
            "Describe intussusception, its classical presentation and its management",
            "Describe the management of hypertrophic pyloric stenosis and anorectal malformations",
            "Outline the management of undescended testis and inguinal hernia in children",
          ],
        },
        {
          slug: "anaesthesia",
          name: "Anaesthesia and Perioperative Care",
          objectives: [
            "Describe preoperative anaesthetic assessment and ASA grading",
            "Compare general, regional and local anaesthetic techniques and their indications",
            "Describe airway assessment and management, including rapid sequence induction",
            "Recognise and manage the common anaesthetic complications",
            "Describe approaches to postoperative analgesia",
          ],
        },
      ],
    },
    {
      slug: "obstetrics-gynaecology",
      levels: [500],
      name: "Obstetrics and Gynaecology",
      shortName: "O&G",
      description:
        "Nigeria's maternal mortality ratio is among the world's highest, and the curriculum reflects that — haemorrhage, eclampsia and obstructed labour are examined relentlessly.",
      topics: [
        {
          slug: "antenatal-care",
          name: "Antenatal Care",
          objectives: [
            "Describe the schedule and content of focused antenatal care",
            "Confirm pregnancy and establish gestational age clinically and by ultrasound",
            "Describe routine antenatal screening and prophylaxis, including intermittent preventive treatment for malaria",
            "Identify high-risk pregnancy and describe appropriate referral",
            "Counsel on nutrition, danger signs and birth preparedness",
          ],
        },
        {
          slug: "normal-labour",
          name: "Normal Labour and Delivery",
          objectives: [
            "Describe the physiology and stages of labour",
            "Describe the mechanism of normal labour in vertex presentation",
            "Use and interpret the partograph to monitor labour progress",
            "Conduct a normal delivery and manage the third stage actively",
            "Describe immediate newborn care and the essentials of the puerperium",
          ],
        },
        {
          slug: "antepartum-haemorrhage",
          name: "Antepartum Haemorrhage",
          objectives: [
            "Define antepartum haemorrhage and list its causes",
            "Distinguish placenta praevia from abruptio placentae clinically",
            "Describe the assessment and resuscitation of a bleeding pregnant woman",
            "Justify the timing and mode of delivery in each cause",
          ],
        },
        {
          slug: "postpartum-haemorrhage",
          name: "Postpartum Haemorrhage",
          description:
            "The leading direct cause of maternal death in Nigeria — a guaranteed examination topic.",
          objectives: [
            "Define primary and secondary postpartum haemorrhage",
            "Classify the causes using the four Ts and identify the risk factors for each",
            "Describe the stepwise medical, mechanical and surgical management of atonic PPH",
            "Describe the prevention of PPH by active management of the third stage",
            "Outline the management of retained placenta and of uterine inversion",
          ],
        },
        {
          slug: "hypertensive-disorders-pregnancy",
          name: "Hypertensive Disorders of Pregnancy",
          objectives: [
            "Classify the hypertensive disorders of pregnancy",
            "Describe the pathophysiology of pre-eclampsia",
            "Recognise severe features and impending eclampsia",
            "Describe the management of eclampsia including magnesium sulphate regimens",
            "Justify the timing of delivery and describe postpartum follow-up",
          ],
        },
        {
          slug: "obstructed-labour",
          name: "Obstructed Labour and Obstetric Fistula",
          objectives: [
            "Recognise obstructed labour and describe its causes",
            "Describe the maternal and fetal complications of prolonged obstructed labour",
            "Describe the management of obstructed labour and the indications for caesarean section",
            "Describe vesicovaginal fistula, its prevention, classification and repair",
          ],
        },
        {
          slug: "puerperal-sepsis",
          name: "Puerperal Sepsis and Infection",
          objectives: [
            "Define puerperal pyrexia and generate a differential diagnosis",
            "Describe the pathogenesis, risk factors and organisms of puerperal sepsis",
            "Outline investigation and antibiotic management",
            "Describe prevention through clean delivery practice",
          ],
        },
        {
          slug: "ectopic-abortion",
          name: "Ectopic Pregnancy and Abortion",
          objectives: [
            "Describe the risk factors, presentation and diagnosis of ectopic pregnancy",
            "Outline medical and surgical management of ectopic pregnancy",
            "Classify abortion and describe the management of each type",
            "Describe the complications of unsafe abortion and the principles of post-abortion care",
          ],
        },
        {
          slug: "contraception",
          name: "Contraception and Family Planning",
          objectives: [
            "Describe the mechanism, efficacy, advantages and drawbacks of each contraceptive method",
            "Apply medical eligibility criteria to select a method for a given patient",
            "Counsel on contraceptive choice, including postpartum and post-abortion contraception",
            "Describe emergency contraception and permanent methods",
          ],
        },
        {
          slug: "infertility",
          name: "Infertility",
          objectives: [
            "Define infertility and describe its causes in both partners",
            "Outline the systematic investigation of the infertile couple",
            "Describe the management of tubal, ovulatory and male factor infertility",
            "Discuss assisted reproductive techniques and the social context of infertility in Nigeria",
          ],
        },
        {
          slug: "abnormal-uterine-bleeding",
          name: "Abnormal Uterine Bleeding and Fibroids",
          objectives: [
            "Classify abnormal uterine bleeding using the PALM-COEIN system",
            "Investigate abnormal uterine bleeding by age group",
            "Describe the presentation and management of uterine fibroids",
            "Describe the management of dysmenorrhoea and of endometriosis",
          ],
        },
        {
          slug: "gynaecological-oncology",
          name: "Gynaecological Oncology",
          objectives: [
            "Describe the aetiology, screening and prevention of cervical cancer including HPV vaccination",
            "Stage cervical cancer and outline its management",
            "Describe the presentation and management of ovarian and endometrial cancer",
            "Describe gestational trophoblastic disease and its follow-up",
          ],
        },
      ],
    },
    {
      slug: "paediatrics",
      levels: [500],
      name: "Paediatrics and Child Health",
      shortName: "Paeds",
      topics: [
        {
          slug: "paediatric-history-exam",
          name: "Paediatric History and Examination",
          objectives: [
            "Take a paediatric history including birth, feeding, immunisation and developmental history",
            "Examine a child appropriately for age and gain cooperation",
            "Measure and plot growth parameters and interpret a growth chart",
            "Present a paediatric case with an age-appropriate differential diagnosis",
          ],
        },
        {
          slug: "neonatology",
          name: "Neonatology",
          objectives: [
            "Describe normal newborn adaptation and routine care at delivery",
            "Perform newborn resuscitation according to a recognised algorithm",
            "Describe the causes, assessment and management of neonatal jaundice, including exchange transfusion criteria",
            "Recognise and manage neonatal sepsis and birth asphyxia",
            "Describe the care of the preterm and low birth weight infant, including kangaroo mother care",
          ],
        },
        {
          slug: "growth-development",
          name: "Growth and Development",
          objectives: [
            "Describe normal growth patterns from infancy to adolescence",
            "State the developmental milestones in the four domains and recognise delay",
            "Assess and investigate a child with failure to thrive",
            "Describe puberty and its normal variations",
          ],
        },
        {
          slug: "nutrition-malnutrition",
          name: "Nutrition and Malnutrition",
          objectives: [
            "Describe infant feeding recommendations including exclusive breastfeeding and complementary feeding",
            "Classify protein-energy malnutrition and distinguish kwashiorkor from marasmus",
            "Describe the ten steps of inpatient management of severe acute malnutrition",
            "Describe micronutrient deficiencies, particularly vitamin A, iron and iodine",
          ],
        },
        {
          slug: "immunisation",
          name: "Immunisation",
          objectives: [
            "State the Nigerian National Programme on Immunisation schedule with doses and routes",
            "Explain the cold chain and the consequences of its failure",
            "Describe contraindications, adverse events following immunisation and true versus false contraindications",
            "Discuss the barriers to immunisation coverage in Nigeria and strategies to address them",
          ],
        },
        {
          slug: "childhood-infections",
          name: "Common Childhood Infections",
          objectives: [
            "Recognise and manage measles and its complications",
            "Describe childhood pneumonia and apply the IMCI classification and treatment",
            "Manage diarrhoeal disease including assessment of dehydration and ORS/zinc therapy",
            "Describe the presentation and management of malaria in children",
            "Recognise childhood tuberculosis and describe its diagnosis and treatment",
          ],
        },
        {
          slug: "paediatric-sickle-cell",
          name: "Sickle Cell Disease in Childhood",
          objectives: [
            "Describe the age at presentation and the typical early manifestations including dactylitis",
            "Recognise and manage acute splenic sequestration and acute chest syndrome",
            "Describe routine prophylaxis, immunisation and parental counselling",
            "Explain newborn screening and its role in reducing early mortality",
          ],
        },
        {
          slug: "paediatric-cardiology",
          name: "Congenital and Acquired Heart Disease",
          objectives: [
            "Classify congenital heart disease into cyanotic and acyanotic lesions",
            "Describe the presentation and management of ventricular septal defect and patent ductus arteriosus",
            "Describe tetralogy of Fallot and the management of a hypercyanotic spell",
            "Recognise heart failure in infants and children and describe its management",
          ],
        },
        {
          slug: "paediatric-emergencies",
          name: "Paediatric Emergencies",
          objectives: [
            "Assess and stabilise a critically ill child using a structured approach",
            "Manage febrile convulsions and status epilepticus in children",
            "Describe the management of severe dehydration and shock in a child",
            "Recognise and manage common childhood poisonings, particularly kerosene ingestion",
          ],
        },
      ],
    },
    {
      slug: "community-medicine",
      levels: [500],
      name: "Community Medicine and Public Health",
      shortName: "Comm Med",
      topics: [
        {
          slug: "epidemiology",
          name: "Epidemiology",
          objectives: [
            "Define and calculate incidence, prevalence, and the measures of association",
            "Compare study designs and state the strengths and weaknesses of each",
            "Explain bias, confounding and the criteria for causal inference",
            "Interpret sensitivity, specificity and predictive values of a screening test",
            "Describe the principles and criteria for a screening programme",
          ],
        },
        {
          slug: "biostatistics",
          name: "Biostatistics",
          objectives: [
            "Distinguish types of data and select appropriate summary measures",
            "Interpret measures of central tendency, dispersion and the normal distribution",
            "Explain hypothesis testing, p-values and confidence intervals",
            "Select an appropriate statistical test for a given study design",
            "Calculate sample size and explain its determinants",
          ],
        },
        {
          slug: "primary-health-care",
          name: "Primary Health Care",
          objectives: [
            "State the principles and components of primary health care from the Alma-Ata Declaration",
            "Describe the structure of the Nigerian health system across its three tiers",
            "Explain the concept of universal health coverage and the role of the NHIS",
            "Evaluate the successes and constraints of primary health care implementation in Nigeria",
          ],
        },
        {
          slug: "disease-surveillance",
          name: "Disease Surveillance and Outbreak Investigation",
          objectives: [
            "Describe the Integrated Disease Surveillance and Response strategy",
            "List the notifiable diseases in Nigeria and the notification procedure",
            "Describe the steps of an outbreak investigation in order",
            "Construct and interpret an epidemic curve",
            "Describe the role of the Nigeria Centre for Disease Control",
          ],
        },
        {
          slug: "environmental-health",
          name: "Environmental and Occupational Health",
          objectives: [
            "Describe water supply, quality standards and methods of purification",
            "Describe sanitation, waste disposal and vector control",
            "Explain the health effects of air and indoor pollution",
            "Describe common occupational diseases and the principles of their prevention",
          ],
        },
        {
          slug: "maternal-child-health",
          name: "Maternal and Child Health",
          objectives: [
            "Define and interpret maternal mortality ratio, infant mortality rate and under-five mortality rate",
            "Describe the determinants of maternal mortality in Nigeria and the three delays model",
            "Describe safe motherhood interventions and their evidence base",
            "Explain the components of child survival strategies",
          ],
        },
        {
          slug: "health-education",
          name: "Health Education and Promotion",
          objectives: [
            "Distinguish health education from health promotion",
            "Apply behaviour change models to a public health problem",
            "Design a health education intervention for a defined community",
            "Describe the levels of disease prevention with examples of each",
          ],
        },
      ],
    },
    {
      slug: "psychiatry",
      levels: [500],
      name: "Psychiatry and Mental Health",
      topics: [
        {
          slug: "psychiatric-assessment",
          name: "Psychiatric History and Mental State Examination",
          objectives: [
            "Take a full psychiatric history including premorbid personality and developmental history",
            "Conduct and record a mental state examination under its standard headings",
            "Describe and correctly use the terms for disorders of perception, thought and mood",
            "Perform a structured risk assessment for suicide and for violence",
          ],
        },
        {
          slug: "schizophrenia",
          name: "Schizophrenia and Psychotic Disorders",
          objectives: [
            "State the diagnostic criteria for schizophrenia and describe its subtypes",
            "Distinguish positive, negative and cognitive symptoms",
            "Describe the aetiological models of schizophrenia",
            "Outline pharmacological and psychosocial management and describe antipsychotic adverse effects",
            "Recognise and manage extrapyramidal side effects and neuroleptic malignant syndrome",
          ],
        },
        {
          slug: "mood-disorders",
          name: "Mood Disorders",
          objectives: [
            "Diagnose a depressive episode and assess its severity",
            "Diagnose mania and bipolar affective disorder",
            "Describe the management of depression including antidepressants and psychotherapy",
            "Describe mood stabilisers and the monitoring required for lithium",
            "Assess suicide risk and describe the management of a suicidal patient",
          ],
        },
        {
          slug: "anxiety-disorders",
          name: "Anxiety and Somatoform Disorders",
          objectives: [
            "Distinguish generalised anxiety disorder, panic disorder, phobias and obsessive-compulsive disorder",
            "Describe post-traumatic stress disorder and its management",
            "Describe somatoform and dissociative disorders and their culturally patterned presentations in Nigeria",
            "Outline pharmacological and psychological treatment of anxiety disorders",
          ],
        },
        {
          slug: "substance-use",
          name: "Substance Use Disorders",
          objectives: [
            "Describe the substances commonly misused in Nigeria, including cannabis, tramadol and codeine",
            "Define dependence, tolerance and withdrawal",
            "Recognise and manage alcohol withdrawal and delirium tremens",
            "Describe the principles of detoxification, rehabilitation and relapse prevention",
          ],
        },
        {
          slug: "organic-psychiatry",
          name: "Organic Mental Disorders",
          objectives: [
            "Distinguish delirium from dementia clinically",
            "Investigate and manage an acutely confused patient",
            "Describe the causes and features of the dementias",
            "Recognise the psychiatric presentations of physical illness",
          ],
        },
        {
          slug: "child-psychiatry",
          name: "Child and Adolescent Psychiatry",
          objectives: [
            "Describe the presentation and management of attention deficit hyperactivity disorder",
            "Recognise autism spectrum disorder and describe the approach to management",
            "Describe conduct and emotional disorders of childhood",
            "Recognise child abuse and neglect and describe the appropriate response",
          ],
        },
        {
          slug: "culture-mental-health",
          name: "Culture, Community and Mental Health",
          objectives: [
            "Describe the influence of culture on the presentation and explanatory models of mental illness in Nigeria",
            "Discuss the role of traditional and faith healers and the scope for collaboration",
            "Describe stigma and its consequences for help-seeking",
            "Outline the Nigerian mental health legislation and policy framework",
          ],
        },
      ],
    },
  ],
};

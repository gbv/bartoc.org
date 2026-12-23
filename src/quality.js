// Additional Constraints
export const qualityChecks = [
  { id: "no-extent",
    title: "Missing extent",
    description: "Records without an extent or size",
    jsonpointer: "/extent", fails: item => !item.extent },
  { id: "no-license",
    title: "Missing license",
    description: "Records without a license",
    jsonpointer: "/license", fails: item => !item.license },
  { id: "no-abstract", description: "Main records without an abstract",
    title: "Missing abstract", jsonpointer: "/definition", fails: item => !(item.definition || item.versionOf) },
  { id: "no-homepage",
    description: "Records without a website URL",
    title: "Missing homepage", jsonpointer: "/url", fails: item => !item.url },
  { id: "no-publisher",
    description: "Records without a publisher",
    title: "Missing publisher", jsonpointer: "/publisher", fails: item => !item.publisher },
  { id: "no-subject",
    description: "Main records without a subject",
    title: "Missing subject", jsonpointer: "/subject", fails: item => !(item.subject || item.versionOf) },
  { id: "no-kos-type",
    description: "Main records without a KOS type",
    title: "Missing KOS type", jsonpointer: "/type", fails: item => ((item.type?.length ?? 0) < 2 && !item.versionOf) },
  { id: "no-format",
    title: "Missing format", description: "Records without a format",
    jsonpointer: "/FORMAT", fails: item => !item.FORMAT },
  { id: "no-languages",
    description: "Records without listed content languages.",
    title: "Missing languages", jsonpointer: "/languages", fails: item => !item.languages },
  { id: "api-but-no-examples",
    description: "API endpoints with no notation examples.",
    title: "API provided without notation examples", jsonpointer: "/notationExamples", fails: item => item.API?.length && !item.notationExamples },
  { id: "notation-examples-mismatch",
    title: "Notation examples do not match the notation pattern",
    description: "Records with notation examples that do not match their notation pattern",
    jsonpointer: "/notationExamples",
    fails: ({ notationPattern, notationExamples }) => {
      const pattern = typeof notationPattern === "string" && notationPattern.trim()
      if (!pattern || !Array.isArray(notationExamples) || notationExamples.some(example => typeof example !== "string")) {
        return false
      }
      try {
        RegExp(pattern)
        // Anchor alternatives without renumbering capture groups.
        const regex = RegExp(`^(?:${pattern})$`)
        return notationExamples.some(example => example.trim() && !regex.test(example))
      } catch {
        return false
      }
    } },
]

import AboutPage from "./AboutPage.vue"
import ConceptPage from "./ConceptPage.vue"
import CollectionsPage from "./CollectionsPage.vue"
import ContactPage from "./ContactPage.vue"
import ContributingPage from "./ContributingPage.vue"
import DownloadPage from "./DownloadPage.vue"
import EditPage from "./EditPage.vue"
import ErrorPage from "./ErrorPage.vue"
import HomePage from "./HomePage.vue"
import ItemPage from "./ItemPage.vue"
import MissingSearchPage from "./MissingSearchPage.vue"
import ModelPage from "./ModelPage.vue"
import RegistriesPage from "./RegistriesPage.vue"
import RegistryStatsPage from "./RegistryStatsPage.vue"
import SoftwarePage from "./SoftwarePage.vue"
import SparqlPage from "./SparqlPage.vue"
import StatsPage from "./StatsPage.vue"
import TopRatedPointsPage from "./TopRatedPointsPage.vue"
import notFoundPage from "./NotFoundPage.vue"

export const pages = {
  about: AboutPage,
  concept: ConceptPage,
  collections: CollectionsPage,
  contact: ContactPage,
  contributing: ContributingPage,
  download: DownloadPage,
  edit: EditPage,
  error: ErrorPage,
  home: HomePage,
  missingSearch: MissingSearchPage,
  model: ModelPage,
  registries: RegistriesPage,
  registryStats: RegistryStatsPage,
  registry: ItemPage,
  software: SoftwarePage,
  stats: StatsPage,
  terminology: ItemPage,
  topRatedPoints: TopRatedPointsPage,
  notFound: notFoundPage,
  sparql: SparqlPage,
}

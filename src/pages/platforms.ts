import { createPortfolioPlatform } from '../features/investments/portfolioPlatform'
import { createBrokeragePlatform } from '../features/investments/brokeragePlatform'
import { createInvestmentPerformancePlatform } from '../features/investments/investmentPerformancePlatform'
import { createAggregateAssetHistoryPlatform } from '../features/investments/aggregateAssetHistoryPlatform'
import { createInvestmentMarketPlatform } from '../features/investments/investmentMarketPlatform'
import { createAccountGroupExportPlatform } from '../features/export/accountGroupExportPlatform'
import { createFinancialCalendarPlatform } from '../features/calendar/financialCalendarPlatform'
import { createActionCenterPlatform } from '../features/actions/actionCenterPlatform'
import { createSourceImagePreviewPlatform } from '../features/source-viewer/sourceImagePreviewPlatform'
import { createProtectedPdfPlatform } from '../features/source-viewer/protectedPdfPlatform'

export const portfolioPlatform = createPortfolioPlatform()
export const brokeragePlatform = createBrokeragePlatform()
export const investmentPerformancePlatform = createInvestmentPerformancePlatform()
export const investmentMarketPlatform = createInvestmentMarketPlatform()
export const aggregateAssetHistoryPlatform = createAggregateAssetHistoryPlatform()
export const sourceImagePreviewPlatform = createSourceImagePreviewPlatform()
export const protectedPdfPlatform = createProtectedPdfPlatform()
export const accountGroupExportPlatform = createAccountGroupExportPlatform()
export const financialCalendarPlatform = createFinancialCalendarPlatform()
export const actionCenterPlatform = createActionCenterPlatform()

package expo.modules.unityads

import android.content.Context
import android.util.Log
import android.view.Gravity
import android.view.ViewGroup
import android.widget.FrameLayout
import com.unity3d.ads.IUnityAdsInitializationListener
import com.unity3d.ads.IUnityAdsLoadListener
import com.unity3d.ads.IUnityAdsShowListener
import com.unity3d.ads.UnityAds
import com.unity3d.ads.UnityAdsShowOptions
import com.unity3d.services.banners.BannerErrorInfo
import com.unity3d.services.banners.BannerView
import com.unity3d.services.banners.UnityBannerSize
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.views.ExpoView

private const val UNITY_GAME_ID = "800554218"
private const val UNITY_TEST_MODE = false
private const val TAG = "CandyCrunchUnityAds"

class UnityAdsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("UnityAds")

    AsyncFunction("initialize") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("E_UNITY_ADS_ACTIVITY", "Unity Ads requires an active Android activity.", null)
        return@AsyncFunction
      }

      if (UnityAds.isInitialized) {
        promise.resolve(true)
        return@AsyncFunction
      }

      activity.runOnUiThread {
        UnityAds.initialize(
          activity.applicationContext,
          UNITY_GAME_ID,
          UNITY_TEST_MODE,
          object : IUnityAdsInitializationListener {
            override fun onInitializationComplete() {
              promise.resolve(true)
            }

            override fun onInitializationFailed(
              error: UnityAds.UnityAdsInitializationError,
              message: String
            ) {
              promise.reject("E_UNITY_ADS_INIT", "$error: $message", null)
            }
          }
        )
      }
    }

    AsyncFunction("loadAd") { adUnitId: String, promise: Promise ->
      if (!UnityAds.isInitialized) {
        promise.reject("E_UNITY_ADS_NOT_INITIALIZED", "Unity Ads is not initialized.", null)
        return@AsyncFunction
      }

      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("E_UNITY_ADS_ACTIVITY", "Unity Ads requires an active Android activity.", null)
        return@AsyncFunction
      }

      activity.runOnUiThread {
        UnityAds.load(adUnitId, object : IUnityAdsLoadListener {
          override fun onUnityAdsAdLoaded(loadedAdUnitId: String) {
            promise.resolve(true)
          }

          override fun onUnityAdsFailedToLoad(
            failedAdUnitId: String,
            error: UnityAds.UnityAdsLoadError,
            message: String
          ) {
            promise.reject("E_UNITY_ADS_LOAD", "$failedAdUnitId: $error: $message", null)
          }
        })
      }
    }

    AsyncFunction("showAd") { adUnitId: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("E_UNITY_ADS_ACTIVITY", "Unity Ads requires an active Android activity.", null)
        return@AsyncFunction
      }

      activity.runOnUiThread {
        UnityAds.show(
          activity,
          adUnitId,
          UnityAdsShowOptions(),
          object : IUnityAdsShowListener {
            override fun onUnityAdsShowFailure(
              failedAdUnitId: String,
              error: UnityAds.UnityAdsShowError,
              message: String
            ) {
              promise.reject("E_UNITY_ADS_SHOW", "$failedAdUnitId: $error: $message", null)
            }

            override fun onUnityAdsShowStart(placementId: String) = Unit

            override fun onUnityAdsShowClick(placementId: String) = Unit

            override fun onUnityAdsShowComplete(
              completedAdUnitId: String,
              state: UnityAds.UnityAdsShowCompletionState
            ) {
              promise.resolve(state == UnityAds.UnityAdsShowCompletionState.COMPLETED)
            }
          }
        )
      }
    }

    View(UnityAdsBannerView::class) {
      Prop("placementId") { view: UnityAdsBannerView, placementId: String ->
        view.setPlacementId(placementId)
      }

      OnViewDidUpdateProps { view: UnityAdsBannerView ->
        view.loadBanner()
      }
    }
  }
}

class UnityAdsBannerView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val bannerContainer = FrameLayout(context)
  private var banner: BannerView? = null
  private var placementId: String? = null

  init {
    addView(
      bannerContainer,
      ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT
      )
    )
  }

  fun setPlacementId(value: String) {
    if (placementId == value) return
    placementId = value
    loadBanner()
  }

  fun loadBanner() {
    val unitId = placementId ?: return
    val activity = appContext.currentActivity ?: return
    if (!UnityAds.isInitialized || banner != null) return

    val bannerView = BannerView(activity, unitId, UnityBannerSize(320, 50))
    bannerView.setListener(object : BannerView.IListener {
      override fun onBannerLoaded(bannerView: BannerView) = Unit

      override fun onBannerShown(bannerView: BannerView) = Unit

      override fun onBannerFailedToLoad(bannerView: BannerView, errorInfo: BannerErrorInfo) {
        Log.e(TAG, "Banner load failed for $unitId: ${errorInfo.errorMessage}")
      }

      override fun onBannerClick(bannerView: BannerView) = Unit

      override fun onBannerLeftApplication(bannerView: BannerView) = Unit
    })
    banner = bannerView
    bannerContainer.addView(
      bannerView,
      FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.WRAP_CONTENT,
        ViewGroup.LayoutParams.WRAP_CONTENT,
        Gravity.CENTER
      )
    )
    bannerView.load()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    loadBanner()
  }

  override fun onDetachedFromWindow() {
    banner?.destroy()
    banner = null
    bannerContainer.removeAllViews()
    super.onDetachedFromWindow()
  }
}
